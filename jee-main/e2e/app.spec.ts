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

test.describe('Public Landing, Auth & Accessibility', () => {
  test('landing page renders interactive demo preview without Boards/II PUC text and passes axe scan', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Your JEE preparation.');
    await expect(page.getByText('Sample Demo Data')).toBeVisible();

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/II PUC|KSEAB/i);

    // Switch preview tabs
    await page.getByRole('button', { name: 'Syllabus' }).click();
    await expect(page.getByText('Rotational Motion')).toBeVisible();

    await page.getByRole('button', { name: 'Consistency' }).click();
    await expect(page.getByText(/91-Day Consistency Activity/i)).toBeVisible();

    await page.screenshot({ path: 'test-results/landing-desktop.png', fullPage: false });

    // Verify PWA manifest is served
    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);

    // Automated accessibility audit
    const a11yResults = await new AxeBuilder({ page }).analyze();
    expect(a11yResults.violations).toEqual([]);
  });

  test('protected routes redirect unauthenticated users to /auth', async ({ page }) => {
    await page.goto('/app/syllabus');
    await expect(page).toHaveURL(/\/auth/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Sign in to your workspace');
  });

  test('auth page has Google OAuth button and email form without critical a11y violations', async ({ page }) => {
    await page.goto('/auth');
    await expect(page.getByRole('button', { name: /Continue with Google/i })).toBeVisible();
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

      await page.goto('/auth');
      const overflowAuth = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflowAuth).toBe(false);
    });
  }
});
