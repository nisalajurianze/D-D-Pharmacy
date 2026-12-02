const { test, expect } = require('@playwright/test');

test.describe('Premium Pharmacy E2E Smoke Tests', () => {
  test('Home page loads correctly and has title', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Premium Pharmacy/i);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('Cart drawer opens and is accessible', async ({ page }) => {
    await page.goto('/');
    if ((page.viewportSize()?.width || 0) < 700) {
      await page.getByRole('link', { name: 'Cart', exact: true }).last().click();
      await expect(page).toHaveURL(/\/cart$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Your Pharmacy Cart' })).toBeVisible();
    } else {
      await page.getByRole('button', { name: 'Open mini cart' }).click();
      await expect(page.getByLabel('Mini cart drawer')).toBeVisible();
    }
  });

  test('Admin login page renders', async ({ page }) => {
    await page.goto('http://localhost:5174/login');
    await expect(page.getByRole('heading', { name: 'Admin login' })).toBeVisible();
  });
});
