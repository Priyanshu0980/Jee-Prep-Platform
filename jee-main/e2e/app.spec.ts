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

test.describe('CanonEvent Public Landing, Google-Only Auth & Accessibility', () => {
  test('landing page renders static illustrative preview, FAQs, and zero Boards/ApexJEE wording', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Your JEE preparation. One clear direction.');
    await expect(page.getByText(/Illustrative product preview/i)).toBeVisible();

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/II PUC|KSEAB|ApexJEE/i);

    await page.screenshot({ path: 'test-results/landing-desktop.png', fullPage: false });

    // Toggle FAQ item
    await page.getByRole('button', { name: /How does Myno AI work\?/i }).click();
    await expect(page.getByText(/never invents scores or mutates records silently/i)).toBeVisible();

    const previewSection = page.locator('#preview');
    await previewSection.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'test-results/landing-preview-desktop.png', fullPage: false });

    // Verify PWA manifest is served cleanly with CanonEvent identity
    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifestJson = await manifestRes.json();
    expect(manifestJson.short_name).toBe('CanonEvent');

    const a11yResults = await new AxeBuilder({ page }).analyze();
    expect(a11yResults.violations).toEqual([]);
  });

  test('protected routes (/app, /app/today, /app/reports, /app/syllabus) redirect unauthenticated users to /auth', async ({ page }) => {
    for (const path of ['/app', '/app/today', '/app/reports', '/app/syllabus']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/auth/);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Sign in to CanonEvent');
    }
  });

  test('auth page has ONLY Continue with Google button and passes axe accessibility scan', async ({ page }) => {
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
    test(`no horizontal overflow on landing & auth at ${vp.name} (${vp.width}px)`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      const overflowLanding = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflowLanding).toBe(false);

      if (vp.name === 'mobile-390') {
        await page.screenshot({ path: 'test-results/landing-mobile-390.png', fullPage: false });
      }

      await page.goto('/auth');
      const overflowAuth = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflowAuth).toBe(false);

      if (vp.name === 'mobile-390') {
        await page.screenshot({ path: 'test-results/auth-mobile-390.png', fullPage: false });
      }
    });
  }
});
