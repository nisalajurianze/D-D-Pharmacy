// @ts-check
const { test, expect } = require('@playwright/test');

/**
 * Store Navigation E2E Tests
 * Validates that all critical store pages load without errors.
 */
test.describe('Store Page Navigation', () => {
  const storePages = [
    { path: '/', name: 'Home', heading: /premium pharmacy|D\s*&\s*D/i },
    { path: '/shop', name: 'Shop' },
    { path: '/cart', name: 'Cart' },
    { path: '/login', name: 'Login' },
    { path: '/about', name: 'About' },
    { path: '/contact', name: 'Contact' },
    { path: '/faq', name: 'FAQ' },
    { path: '/privacy', name: 'Privacy' },
    { path: '/terms', name: 'Terms' },
    { path: '/health-tips', name: 'Health Tips' },
    { path: '/forgot-password', name: 'Forgot Password' },
    { path: '/order-lookup', name: 'Order Lookup' },
  ];

  for (const pg of storePages) {
    test(`${pg.name} page loads without errors`, async ({ page }) => {
      const consoleErrors = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });

      await page.goto(pg.path, { waitUntil: 'networkidle' });

      // Page should not show a blank white screen
      const body = page.locator('body');
      await expect(body).not.toBeEmpty();

      // No unexpected console errors (filter out known benign ones)
      const realErrors = consoleErrors.filter(
        (e) => !e.includes('favicon') && !e.includes('serviceWorker') && !e.includes('ResizeObserver')
      );
      expect(realErrors).toHaveLength(0);
    });
  }

  test('404 page renders for unknown route', async ({ page }) => {
    await page.goto('/this-route-does-not-exist');
    await expect(page.locator('body')).toContainText(/not found|404/i);
  });

  test('Navigation bar is visible on home page', async ({ page }) => {
    await page.goto('/');
    const brandLink = page.getByRole('navigation').getByRole('link', { name: 'Premium Pharmacy home' });
    await expect(brandLink).toBeVisible();
  });

  test('Footer is visible on home page', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('footer')).toBeVisible();
  });
});
