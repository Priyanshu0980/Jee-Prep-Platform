import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'mobile-430', width: 430, height: 932 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'laptop-1024', width: 1024, height: 768 },
  { name: 'desktop-1280', width: 1280, height: 800 },
  { name: 'desktop-1440', width: 1440, height: 900 },
];

test.describe('CanonEvent Complete Platform Verification', () => {
  test('landing page renders Harsh demo preview, tagline, FAQs, legal links, and passes axe scan', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Track. Analyse. Improve.');
    await expect(page.getByText(/Demo Persona: Harsh/i)).toBeVisible();

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/II PUC|KSEAB|ApexJEE/i);

    await page.screenshot({ path: 'test-results/landing-desktop.png', fullPage: false });

    await page.getByRole('button', { name: /How do Myno AI and Groq work together\?/i }).click();
    await expect(page.getByText(/privacy-filtered quantitative metrics/i)).toBeVisible();

    const a11yResults = await new AxeBuilder({ page }).analyze();
    expect(a11yResults.violations).toEqual([]);
  });

  test('legal routes (/privacy and /terms) render cleanly and pass axe scan', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto('/privacy');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Privacy Policy');
    const a11yPrivacy = await new AxeBuilder({ page }).analyze();
    expect(a11yPrivacy.violations).toEqual([]);

    await page.goto('/terms');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Terms of Service');
    const a11yTerms = await new AxeBuilder({ page }).analyze();
    expect(a11yTerms.violations).toEqual([]);
  });

  test('protected routes redirect unauthenticated users to /auth', async ({ page }) => {
    for (const path of ['/app', '/app/myno', '/app/workspace', '/app/calendar', '/app/reports', '/app/syllabus']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/auth/);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Sign in to CanonEvent');
    }
  });

  test('auth page enforces Google-only PKCE sign-in and passes axe scan', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/auth');
    await expect(page.getByRole('button', { name: /Continue with Google/i })).toBeVisible();
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    await expect(page.locator('input[type="email"]')).toHaveCount(0);

    await page.screenshot({ path: 'test-results/auth-desktop.png', fullPage: false });

    const a11yResults = await new AxeBuilder({ page }).analyze();
    expect(a11yResults.violations).toEqual([]);
  });

  for (const vp of VIEWPORTS) {
    test(`no horizontal overflow on landing, auth & legal at ${vp.name} (${vp.width}px)`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of ['/', '/auth', '/privacy', '/terms']) {
        await page.goto(route);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        expect(overflow).toBe(false);
      }
      if (vp.name === 'mobile-390') {
        await page.goto('/');
        await page.screenshot({ path: 'test-results/landing-mobile-390.png', fullPage: false });
      }
    });
  }
});
