// @ts-check
const { test, expect } = require('@playwright/test');

const ADMIN_BASE = 'http://localhost:5174';

/**
 * Admin Dashboard E2E Tests
 * Tests admin login page, dashboard, and RBAC redirect behavior.
 */
test.describe('Admin Dashboard', () => {
  test('Admin login page renders correctly', async ({ page }) => {
    await page.goto(`${ADMIN_BASE}/login`);
    await expect(page.getByRole('heading', { name: /admin login/i })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /email/i })).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

  test('Admin login form has submit button', async ({ page }) => {
    await page.goto(`${ADMIN_BASE}/login`);
    const submitButton = page.getByRole('button', { name: /sign in|login|submit/i });
    await expect(submitButton.first()).toBeVisible();
  });

  test('Unauthenticated access to admin dashboard redirects to login', async ({ page }) => {
    await page.goto(`${ADMIN_BASE}/admin/dashboard`);
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });

  test('Unauthenticated access to admin orders redirects to login', async ({ page }) => {
    await page.goto(`${ADMIN_BASE}/admin/orders`);
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });

  test('Unauthenticated access to admin products redirects to login', async ({ page }) => {
    await page.goto(`${ADMIN_BASE}/admin/products`);
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });

  test('Unauthenticated access to admin users redirects to login', async ({ page }) => {
    await page.goto(`${ADMIN_BASE}/admin/users`);
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });

  test('Unauthenticated access to admin settings redirects to login', async ({ page }) => {
    await page.goto(`${ADMIN_BASE}/admin/advanced-settings`);
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });

  test('Unauthenticated access to admin audit logs redirects to login', async ({ page }) => {
    await page.goto(`${ADMIN_BASE}/admin/audit-logs`);
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });

  test('Admin login form shows validation on empty submit', async ({ page }) => {
    await page.goto(`${ADMIN_BASE}/login`);
    const emailInput = page.getByRole('textbox', { name: /email/i });
    await emailInput.fill('');
    const submitButton = page.getByRole('button', { name: /sign in|login|submit/i });
    await submitButton.first().click();
    const isValid = await emailInput.evaluate((el) => el.checkValidity());
    expect(isValid).toBe(false);
    await expect(page).toHaveURL(/\/login/);
  });
});
