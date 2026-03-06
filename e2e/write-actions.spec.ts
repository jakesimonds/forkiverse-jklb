import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import { fileURLToPath } from 'url';
import * as path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const HANDLE = process.env.MASTODON_HANDLE!;
const EMAIL = process.env.MASTODON_EMAIL!;
const PASSWORD = process.env.MASTODON_PASSWORD!;

const SCREENSHOT_DIR = './screenshots';
const AUTH_STATE_PATH = './e2e/auth-state.json';

test.beforeAll(async () => {
  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }
});

/**
 * Helper: Log in via stored auth state or full OAuth flow.
 * Returns true if login succeeded and feed is visible.
 */
async function ensureLoggedIn(page: import('@playwright/test').Page): Promise<boolean> {
  // Try stored auth state first (faster)
  if (fs.existsSync(AUTH_STATE_PATH)) {
    const authState = JSON.parse(fs.readFileSync(AUTH_STATE_PATH, 'utf-8'));
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.evaluate((state) => {
      for (const [key, value] of Object.entries(state.localStorage || {})) {
        localStorage.setItem(key, value as string);
      }
    }, authState);
    await page.reload();
    await page.waitForTimeout(3000);

    // Check if we have posts
    const hasPost = await page.locator('article[data-post-uri]').first().isVisible({ timeout: 5000 }).catch(() => false);
    if (hasPost) return true;
  }

  // Fall back to full OAuth flow
  if (!HANDLE || !EMAIL || !PASSWORD) return false;

  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  // Enter handle
  const loginInput = page.locator('input[placeholder="user@theforkiverse.com"]');
  if (!await loginInput.isVisible({ timeout: 5000 }).catch(() => false)) return false;
  await loginInput.fill(HANDLE);

  // Click Log In
  await page.locator('button[type="submit"]:has-text("Log in")').click();

  // Wait for Mastodon OAuth page
  try {
    await page.waitForURL(/theforkiverse\.com/, { timeout: 20_000 });
  } catch {
    return false;
  }
  await page.waitForTimeout(2000);

  // Handle Mastodon login
  const emailField = page.locator('input[name="user[email]"], input#user_email, input[type="email"]');
  const authorizeButton = page.locator('button[type="submit"]:has-text("Authorize"), button:has-text("Allow"), input[type="submit"][value="Authorize"]');

  if (await emailField.first().isVisible({ timeout: 5000 }).catch(() => false)) {
    const passwordField = page.locator('input[name="user[password]"], input#user_password, input[type="password"]');
    await emailField.first().fill(EMAIL);
    await passwordField.first().fill(PASSWORD);
    await page.locator('button[type="submit"], input[type="submit"]').first().click();
    await page.waitForTimeout(4000);

    const authBtn = page.locator('button[type="submit"]:has-text("Authorize"), button:has-text("Allow"), input[type="submit"][value="Authorize"], button[type="submit"]:has-text("AUTHORIZE")');
    if (await authBtn.first().isVisible({ timeout: 5000 }).catch(() => false)) {
      await authBtn.first().click();
    }
  } else if (await authorizeButton.first().isVisible({ timeout: 3000 }).catch(() => false)) {
    await authorizeButton.first().click();
  }

  // Wait for redirect back
  try {
    await page.waitForURL(/localhost|127\.0\.0\.1/, { timeout: 30_000 });
  } catch {
    return false;
  }

  await page.waitForTimeout(8000);
  return await page.locator('article[data-post-uri]').first().isVisible({ timeout: 5000 }).catch(() => false);
}

/**
 * Helper: dismiss any modals (Moment of Reflection, etc.)
 */
async function dismissModals(page: import('@playwright/test').Page) {
  try {
    const skipButton = page.locator('text=Skip');
    if (await skipButton.isVisible({ timeout: 500 })) {
      await skipButton.click();
      await page.waitForTimeout(300);
    }
  } catch {
    // No modal
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
}

test.describe('Write Actions — Authenticated API Verification', () => {
  test.setTimeout(120_000);
  test.describe.configure({ mode: 'serial' });

  test('like/unlike toggle produces 200 responses', async ({ page }) => {
    const loggedIn = await ensureLoggedIn(page);
    if (!loggedIn) {
      test.skip(true, 'OAuth login not available — skipping write action test');
      return;
    }

    await page.setViewportSize({ width: 1200, height: 900 });
    await dismissModals(page);

    // Collect network responses for favourite/unfavourite endpoints
    const apiResponses: { url: string; status: number; method: string }[] = [];
    const consoleErrors: string[] = [];

    page.on('response', (resp) => {
      const url = resp.url();
      if (url.includes('/favourite') || url.includes('/unfavourite')) {
        apiResponses.push({ url, status: resp.status(), method: resp.request().method() });
      }
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Verify we have a post
    const postCard = page.locator('article[data-post-uri]').first();
    await expect(postCard).toBeVisible();

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'write-actions-01-before-like.png') });

    // Press 'l' to like
    await page.keyboard.press('l');
    await page.waitForTimeout(2000);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'write-actions-02-after-like.png') });

    // Press 'l' again to unlike
    await page.keyboard.press('l');
    await page.waitForTimeout(2000);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'write-actions-03-after-unlike.png') });

    // Verify API calls
    console.log('Like/unlike API responses:', JSON.stringify(apiResponses, null, 2));
    console.log('Console errors:', consoleErrors);

    // We expect at least one favourite or unfavourite call
    const likeResponses = apiResponses.filter(r => r.url.includes('/favourite') || r.url.includes('/unfavourite'));
    expect(likeResponses.length).toBeGreaterThan(0);

    // All should be 200
    for (const r of likeResponses) {
      expect(r.status).toBe(200);
    }

    // No console errors related to the action
    const actionErrors = consoleErrors.filter(e => e.toLowerCase().includes('favourite') || e.toLowerCase().includes('like'));
    expect(actionErrors).toHaveLength(0);
  });

  test('boost/unboost toggle produces 200 responses', async ({ page }) => {
    const loggedIn = await ensureLoggedIn(page);
    if (!loggedIn) {
      test.skip(true, 'OAuth login not available — skipping write action test');
      return;
    }

    await page.setViewportSize({ width: 1200, height: 900 });
    await dismissModals(page);

    // Collect network responses for reblog/unreblog endpoints
    const apiResponses: { url: string; status: number; method: string }[] = [];
    const consoleErrors: string[] = [];

    page.on('response', (resp) => {
      const url = resp.url();
      if (url.includes('/reblog') || url.includes('/unreblog')) {
        apiResponses.push({ url, status: resp.status(), method: resp.request().method() });
      }
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Verify we have a post
    const postCard = page.locator('article[data-post-uri]').first();
    await expect(postCard).toBeVisible();

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'write-actions-04-before-boost.png') });

    // Press 'b' to boost
    await page.keyboard.press('b');
    await page.waitForTimeout(2000);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'write-actions-05-after-boost.png') });

    // Press 'b' again to unboost
    await page.keyboard.press('b');
    await page.waitForTimeout(2000);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'write-actions-06-after-unboost.png') });

    // Verify API calls
    console.log('Boost/unboost API responses:', JSON.stringify(apiResponses, null, 2));
    console.log('Console errors:', consoleErrors);

    // We expect at least one reblog or unreblog call
    const boostResponses = apiResponses.filter(r => r.url.includes('/reblog') || r.url.includes('/unreblog'));
    expect(boostResponses.length).toBeGreaterThan(0);

    // All should be 200
    for (const r of boostResponses) {
      expect(r.status).toBe(200);
    }

    // No console errors related to the action
    const actionErrors = consoleErrors.filter(e => e.toLowerCase().includes('reblog') || e.toLowerCase().includes('boost'));
    expect(actionErrors).toHaveLength(0);
  });

  test('no 4xx/5xx errors during write actions session', async ({ page }) => {
    const loggedIn = await ensureLoggedIn(page);
    if (!loggedIn) {
      test.skip(true, 'OAuth login not available — skipping write action test');
      return;
    }

    await page.setViewportSize({ width: 1200, height: 900 });
    await dismissModals(page);

    // Collect ALL network errors (4xx/5xx)
    const networkErrors: { url: string; status: number }[] = [];
    const allConsoleWarnings: string[] = [];

    page.on('response', (resp) => {
      if (resp.status() >= 400) {
        networkErrors.push({ url: resp.url(), status: resp.status() });
      }
    });
    page.on('console', (msg) => {
      if (msg.type() === 'warning' || msg.type() === 'error') {
        allConsoleWarnings.push(`[${msg.type()}] ${msg.text()}`);
      }
    });

    const postCard = page.locator('article[data-post-uri]').first();
    await expect(postCard).toBeVisible();

    // Run through all actions quickly
    await page.keyboard.press('l'); // like
    await page.waitForTimeout(1500);
    await page.keyboard.press('l'); // unlike
    await page.waitForTimeout(1500);
    await page.keyboard.press('b'); // boost
    await page.waitForTimeout(1500);
    await page.keyboard.press('b'); // unboost
    await page.waitForTimeout(1500);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'write-actions-07-all-actions-done.png') });

    // Log everything for debugging
    console.log('Network errors (4xx/5xx):', JSON.stringify(networkErrors, null, 2));
    console.log('Console warnings/errors:', allConsoleWarnings);

    // Filter out expected 404s (e.g., favicon, sourcemaps) — only care about API errors
    const apiErrors = networkErrors.filter(e =>
      e.url.includes('/api/') && !e.url.includes('favicon') && !e.url.includes('.map')
    );

    expect(apiErrors).toHaveLength(0);
  });
});
