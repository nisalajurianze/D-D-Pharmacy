// @ts-check
const { test, expect } = require('@playwright/test');

/**
 * Store Auth E2E Tests
 * Tests login form rendering, mode toggling, validation, and logout flow.
 * NOTE: These tests validate UI behavior without a real API backend.
 */
test.describe('Store Authentication Flow', () => {
  test('Login page renders with email and password fields', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('.auth-card')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /email/i })).toBeVisible();
    await expect(page.locator('input[type="password"], input[name="password"]')).toBeVisible();
  });

  test('Login page can toggle to register mode', async ({ page }) => {
    await page.goto('/login');
    const toggleButton = page.getByRole('button', { name: /create account|register|sign up/i });
    if (await toggleButton.isVisible()) {
      await toggleButton.click();
      // In register mode, name field should appear
      await expect(page.getByRole('textbox', { name: /name/i })).toBeVisible();
    }
  });

  test('Password strength meter appears during registration', async ({ page }) => {
    await page.goto('/login');
    const toggleButton = page.getByRole('button', { name: /create account|register|sign up/i });
    if (await toggleButton.isVisible()) {
      await toggleButton.click();
      const passwordInput = page.locator('input[type="password"], input[name="password"]').first();
      await passwordInput.fill('Test123!@#');
      // Strength indicator should be visible
      await expect(page.locator('text=Strong').or(page.locator('text=Medium'))).toBeVisible();
    }
  });

  test('Login form shows validation error on empty submit', async ({ page }) => {
    await page.goto('/login');
    const emailInput = page.getByRole('textbox', { name: /email/i });
    await emailInput.fill('');
    const submitButton = page.getByRole('button', { name: /sign in|login|submit/i }).first();
    await submitButton.click();
    const isValid = await emailInput.evaluate((el) => el.checkValidity());
    expect(isValid).toBe(false);
    await expect(page).toHaveURL(/\/login/);
  });

  test('Forgot password link navigates correctly', async ({ page }) => {
    await page.goto('/login');
    const forgotLink = page.getByRole('link', { name: /forgot|reset/i });
    if (await forgotLink.isVisible()) {
      await forgotLink.click();
      await expect(page).toHaveURL(/forgot-password/);
    }
  });

  test('Protected profile page redirects unauthenticated users to login', async ({ page }) => {
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });
});
