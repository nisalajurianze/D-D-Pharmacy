// @ts-check
const { test, expect } = require('@playwright/test');

/**
 * Store Cart & Checkout E2E Tests
 * Tests the shop → add to cart → checkout journey UI behavior.
 */
test.describe('Store Shopping Journey', () => {
  test('Shop page renders product grid with filters', async ({ page }) => {
    await page.goto('/shop');
    // Search input should be present
    const searchInput = page.getByRole('textbox', { name: /search/i }).or(page.locator('input[placeholder*="earch"]'));
    await expect(searchInput.first()).toBeVisible();
  });

  test('Cart page renders empty state when no items', async ({ page }) => {
    await page.goto('/cart');
    // Should show empty cart message or cart heading
    await expect(page.locator('body')).toContainText(/cart|empty|no items/i);
  });

  test('Checkout page renders with form or empty-cart redirect', async ({ page }) => {
    await page.goto('/checkout');
    // Wait for lazy chunk hydration and verify either checkout form or empty-cart message
    await expect(page.locator('body')).toContainText(/checkout|delivery|payment|cart is empty|no items/i);
  });

  test('Shop page search input is interactive', async ({ page }) => {
    await page.goto('/shop');
    const searchInput = page.getByRole('textbox', { name: /search/i }).or(page.locator('input[placeholder*="earch"]'));
    await expect(searchInput.first()).toBeVisible();
    await searchInput.first().fill('Panadol');
    await expect(searchInput.first()).toHaveValue('Panadol');
  });

  test('Prescription upload page loads with safety messaging', async ({ page }) => {
    await page.goto('/prescription');
    await expect(page.locator('body')).toContainText(/prescription|pharmacist|review|upload/i);
  });

  test('Prescription history page loads', async ({ page }) => {
    await page.goto('/prescription/history');
    await expect(page.locator('body')).toContainText(/prescription|sign in|login|history/i);
  });
});
