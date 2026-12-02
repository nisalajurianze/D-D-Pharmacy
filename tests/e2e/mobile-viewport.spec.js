// @ts-check
const { test, expect } = require('@playwright/test');

/**
 * Mobile Viewport E2E Tests
 * Runs key user flows at 390×844 (Pixel 7) to verify mobile responsiveness.
 * These tests run only in the mobile-chromium project (Pixel 7 device).
 */
test.describe('Mobile Viewport Tests', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Mobile tests are Chromium-only');

  test('Home page has no horizontal overflow on mobile', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflow).toBe(false);
  });

  test('Shop page has no horizontal overflow on mobile', async ({ page }) => {
    await page.goto('/shop');
    await page.waitForLoadState('networkidle');

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflow).toBe(false);
  });

  test('Login page has no horizontal overflow on mobile', async ({ page }) => {
    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflow).toBe(false);
  });

  test('Cart page has no horizontal overflow on mobile', async ({ page }) => {
    await page.goto('/cart');
    await page.waitForLoadState('networkidle');

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflow).toBe(false);
  });

  test('Checkout page has no horizontal overflow on mobile', async ({ page }) => {
    await page.goto('/checkout');
    await page.waitForLoadState('networkidle');

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflow).toBe(false);
  });

  test('Health tips page has no horizontal overflow on mobile', async ({ page }) => {
    await page.goto('/health-tips');
    await page.waitForLoadState('networkidle');

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflow).toBe(false);
  });

  test('Contact page has no horizontal overflow on mobile', async ({ page }) => {
    await page.goto('/contact');
    await page.waitForLoadState('networkidle');

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflow).toBe(false);
  });

  test('Mobile navigation is accessible', async ({ page }) => {
    await page.goto('/');
    // Mobile nav should have at least one visible navigation landmark
    const nav = page.locator('nav').first();
    await expect(nav).toBeVisible();
  });

  test('Admin login has no horizontal overflow on mobile', async ({ page }) => {
    await page.goto('http://localhost:5174/login');
    await page.waitForLoadState('networkidle');

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflow).toBe(false);
  });
});
