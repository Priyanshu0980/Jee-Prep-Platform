import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { user, adminClient } = await authenticateRequest(req);
    const email = (user.email || '').trim().toLowerCase();
    const ownerEmailEnv = (Deno.env.get('OWNER_EMAIL') || '').trim().toLowerCase();

    if (req.method === 'GET') {
      const { data: grant } = await adminClient
        .from('app_access_grants')
        .select('*')
        .ilike('email', email)
        .is('revoked_at', null)
        .maybeSingle();

      if (grant && (!grant.expires_at || Date.parse(grant.expires_at) > Date.now())) {
        if (!grant.accepted_by) {
          await adminClient
            .from('app_access_grants')
            .update({ accepted_by: user.id, accepted_at: new Date().toISOString() })
            .eq('id', grant.id);
        }
        return jsonResponse({ allowed: true, role: grant.role, email, bootstrapOwnerAvailable: false });
      }

      // Check if an initial owner exists yet
      const { count: ownerCount } = await adminClient
        .from('app_access_grants')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'owner')
        .is('revoked_at', null);

      const noOwnerYet = (ownerCount ?? 0) === 0;
      const matchesOwnerEnv = Boolean(ownerEmailEnv && email === ownerEmailEnv);

      if (matchesOwnerEnv && noOwnerYet) {
        await adminClient.from('app_access_grants').upsert({
          email,
          role: 'owner',
          accepted_by: user.id,
          accepted_at: new Date().toISOString(),
          notes: 'Provisioned via OWNER_EMAIL',
        }, { onConflict: 'email' });
        return jsonResponse({ allowed: true, role: 'owner', email, bootstrapOwnerAvailable: false });
      }

      const { data: allGrants } = await adminClient
        .from('app_access_grants')
        .select('id, email, role, invite_code, expires_at, accepted_at, revoked_at, created_at')
        .order('created_at', { ascending: false })
        .limit(30);

      const isAdminOrOwner = grant?.role === 'owner' || grant?.role === 'admin';

      return jsonResponse({
        allowed: false,
        role: null,
        email,
        bootstrapOwnerAvailable: noOwnerYet && (!ownerEmailEnv || email === ownerEmailEnv),
        grants: isAdminOrOwner ? allGrants : undefined,
      });
    }

    if (req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const action = String(body.action || '');

      if (action === 'claim_owner') {
        const { count: ownerCount } = await adminClient
          .from('app_access_grants')
          .select('id', { count: 'exact', head: true })
          .eq('role', 'owner')
          .is('revoked_at', null);

        if ((ownerCount ?? 0) > 0) {
          return jsonResponse({ error: 'An Owner is already provisioned for this CanonEvent deployment.' }, 403);
        }
        if (ownerEmailEnv && email !== ownerEmailEnv) {
          return jsonResponse({ error: 'This deployment restricts initial Owner provisioning to OWNER_EMAIL.' }, 403);
        }

        await adminClient.from('app_access_grants').upsert({
          email,
          role: 'owner',
          accepted_by: user.id,
          accepted_at: new Date().toISOString(),
          notes: 'Initial Owner bootstrap',
        }, { onConflict: 'email' });

        await adminClient.from('security_activity').insert({
          user_id: user.id,
          event_type: 'owner_provisioned',
          device_label: req.headers.get('user-agent')?.slice(0, 120) || 'Browser',
          metadata: { email },
        });

        return jsonResponse({ allowed: true, role: 'owner' });
      }

      if (action === 'claim_invite') {
        const code = String(body.inviteCode || '').trim();
        if (!code) return jsonResponse({ error: 'Invitation code is required.' }, 400);

        const { data: invite } = await adminClient
          .from('app_access_grants')
          .select('*')
          .eq('invite_code', code)
          .is('revoked_at', null)
          .maybeSingle();

        if (!invite) {
          return jsonResponse({ error: 'Invalid or revoked invitation code.' }, 404);
        }
        if (invite.expires_at && Date.parse(invite.expires_at) < Date.now()) {
          return jsonResponse({ error: 'This invitation code has expired.' }, 410);
        }
        if (invite.email && invite.email !== '*' && invite.email.toLowerCase() !== email) {
          return jsonResponse({ error: 'This invitation was issued for a different Google email address.' }, 403);
        }

        await adminClient
          .from('app_access_grants')
          .update({
            email: invite.email === '*' ? email : invite.email,
            accepted_by: user.id,
            accepted_at: new Date().toISOString(),
          })
          .eq('id', invite.id);

        return jsonResponse({ allowed: true, role: invite.role });
      }

      // Owner / Admin actions
      const { data: callerGrant } = await adminClient
        .from('app_access_grants')
        .select('role')
        .ilike('email', email)
        .is('revoked_at', null)
        .maybeSingle();

      if (!callerGrant || (callerGrant.role !== 'owner' && callerGrant.role !== 'admin')) {
        return jsonResponse({ error: 'Only Owner or Admin accounts can manage invitations.' }, 403);
      }

      if (action === 'list_grants') {
        const { data: grants } = await adminClient
          .from('app_access_grants')
          .select('id, email, role, invite_code, expires_at, accepted_at, revoked_at, created_at')
          .order('created_at', { ascending: false });
        return jsonResponse({ grants: grants ?? [] });
      }

      if (action === 'create_invite') {
        const targetEmail = String(body.email || '').trim().toLowerCase();
        const role = body.role === 'admin' ? 'admin' : 'member';
        const expiresDays = Math.min(90, Math.max(1, Number(body.expiresDays || 14)));
        if (!targetEmail || !targetEmail.includes('@')) {
          return jsonResponse({ error: 'Provide a valid Google email to invite.' }, 400);
        }
        const inviteCode = `CE-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        const expiresAt = new Date(Date.now() + expiresDays * 86400_000).toISOString();

        const { data: created, error: createErr } = await adminClient
          .from('app_access_grants')
          .upsert({
            email: targetEmail,
            role,
            invite_code: inviteCode,
            invited_by: user.id,
            expires_at: expiresAt,
            revoked_at: null,
          }, { onConflict: 'email' })
          .select('*')
          .single();

        if (createErr) throw createErr;
        return jsonResponse({ grant: created });
      }

      if (action === 'revoke_invite') {
        const grantId = String(body.grantId || '');
        if (!grantId) return jsonResponse({ error: 'grantId required.' }, 400);
        await adminClient
          .from('app_access_grants')
          .update({ revoked_at: new Date().toISOString() })
          .eq('id', grantId)
          .neq('role', 'owner');
        return jsonResponse({ revoked: true });
      }

      return jsonResponse({ error: 'Unknown action.' }, 400);
    }

    return jsonResponse({ error: 'Method not allowed' }, 405);
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INTERNAL_ERROR';
    if (code === 'UNAUTHORIZED') {
      return jsonResponse({ error: 'Authentication required.' }, 401);
    }
    return jsonResponse({ error: 'Access control check failed.' }, 500);
  }
});
