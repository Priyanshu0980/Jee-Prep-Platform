import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const { user, adminClient } = await authenticateRequest(req);
    const body = await req.json().catch(() => ({}));

    if (body.action === 'delete_account') {
      if (body.confirmation !== 'DELETE_MY_ACCOUNT') {
        return jsonResponse({ error: 'Confirmation phrase mismatch.' }, 400);
      }

      // Deleting the auth user cascades across all foreign-keyed user tables
      const { error } = await adminClient.auth.admin.deleteUser(user.id);
      if (error) {
        return jsonResponse({ error: 'Could not delete account: ' + error.message }, 500);
      }

      return jsonResponse({ deleted: true });
    }

    return jsonResponse({ error: 'Unknown account action.' }, 400);
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INTERNAL_ERROR';
    if (code === 'UNAUTHORIZED') {
      return jsonResponse({ error: 'Authentication required.' }, 401);
    }
    return jsonResponse({ error: 'Account action failed.' }, 500);
  }
});
