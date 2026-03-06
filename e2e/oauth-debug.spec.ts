import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import * as path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const HANDLE = process.env.MASTODON_HANDLE!;
const EMAIL = process.env.MASTODON_EMAIL!;
const PASSWORD = process.env.MASTODON_PASSWORD!;

/**
 * Diagnostic test: Full Mastodon OAuth flow + feed load.
 * Clears stale auth, logs in fresh, captures all console + network output.
 */
test('OAuth login and feed debug', async ({ page }) => {
  test.setTimeout(90_000);

  // ── Collect ALL console messages ──
  const consoleLogs: string[] = [];
  page.on('console', (msg) => {
    consoleLogs.push(`[${msg.type()}] ${msg.text()}`);
  });

  // ── Collect failed network requests ──
  const networkErrors: string[] = [];
  page.on('response', (resp) => {
    if (resp.status() >= 400) {
      networkErrors.push(`${resp.status()} ${resp.url()}`);
    }
  });
  page.on('requestfailed', (req) => {
    networkErrors.push(`FAILED ${req.url()} — ${req.failure()?.errorText}`);
  });

  // ── 1. Load the app and clear any stale auth ──
  console.log('→ Loading app and clearing stale state...');
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  // Reload so the app sees a clean slate
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: './screenshots/oauth-01-clean-slate.png' });

  // ── 2. Enter handle ──
  console.log('→ Entering handle:', HANDLE);
  // The inline login is in the header bar (placeholder: user@theforkiverse.com)
  const loginInput = page.locator('input[placeholder="user@theforkiverse.com"]');
  await loginInput.waitFor({ timeout: 10_000 });
  await loginInput.fill(HANDLE);

  // ── 3. Click Log In ──
  console.log('→ Clicking Log In...');
  await page.locator('button[type="submit"]:has-text("Log in")').click();

  // ── 4. Wait for Mastodon OAuth page ──
  console.log('→ Waiting for Mastodon OAuth redirect...');
  await page.waitForURL(/theforkiverse\.com/, { timeout: 20_000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: './screenshots/oauth-02-mastodon-page.png', fullPage: true });
  console.log('→ On Mastodon page:', page.url());

  // ── 5. Handle Mastodon login/authorize ──
  const emailField = page.locator('input[name="user[email]"], input#user_email, input[type="email"]');
  const passwordField = page.locator('input[name="user[password]"], input#user_password, input[type="password"]');
  const authorizeButton = page.locator('button[type="submit"]:has-text("Authorize"), button:has-text("Allow"), input[type="submit"][value="Authorize"]');

  if (await emailField.first().isVisible({ timeout: 5000 }).catch(() => false)) {
    // Need to log in first
    console.log('→ Mastodon login form detected, filling email + password...');
    await emailField.first().fill(EMAIL);
    await passwordField.first().fill(PASSWORD);
    await page.screenshot({ path: './screenshots/oauth-03-filled-login.png' });

    const loginBtn = page.locator('button[type="submit"], input[type="submit"]').first();
    await loginBtn.click();
    console.log('→ Submitted Mastodon login');

    await page.waitForTimeout(4000);
    await page.screenshot({ path: './screenshots/oauth-04-after-mastodon-login.png', fullPage: true });
    console.log('→ After Mastodon login, URL:', page.url());

    // May still need to authorize the app
    const authBtn = page.locator('button[type="submit"]:has-text("Authorize"), button:has-text("Allow"), input[type="submit"][value="Authorize"], button[type="submit"]:has-text("AUTHORIZE")');
    if (await authBtn.first().isVisible({ timeout: 5000 }).catch(() => false)) {
      console.log('→ Clicking Authorize...');
      await authBtn.first().click();
    }
  } else if (await authorizeButton.first().isVisible({ timeout: 3000 }).catch(() => false)) {
    console.log('→ Already logged in on Mastodon, clicking Authorize...');
    await authorizeButton.first().click();
  } else {
    console.log('→ Unknown Mastodon page state — dumping HTML');
    await page.screenshot({ path: './screenshots/oauth-unknown-state.png', fullPage: true });
    const bodyHTML = await page.content();
    console.log('→ Page HTML (first 3000 chars):', bodyHTML.substring(0, 3000));
  }

  // ── 6. Wait for redirect back to app ──
  console.log('→ Waiting for redirect back to app...');
  try {
    await page.waitForURL(/localhost|127\.0\.0\.1/, { timeout: 30_000 });
  } catch {
    console.log('→ STILL NOT REDIRECTED. URL:', page.url());
    await page.screenshot({ path: './screenshots/oauth-stuck.png', fullPage: true });
    throw new Error('Never redirected back to app. URL: ' + page.url());
  }

  console.log('→ Back on app! URL:', page.url());
  await page.screenshot({ path: './screenshots/oauth-05-callback.png', fullPage: true });

  // ── 7. Wait for feed to load (or fail) ──
  console.log('→ Waiting 8s for feed to load...');
  await page.waitForTimeout(8000);
  await page.screenshot({ path: './screenshots/oauth-06-feed-result.png', fullPage: true });

  // ── 8. Check localStorage for token ──
  const token = await page.evaluate(() => localStorage.getItem('forkiverse_oauth_token'));
  console.log('→ Stored token:', token ? `YES (${token.length} chars)` : 'NO');
  if (token) {
    try {
      const parsed = JSON.parse(token);
      console.log('→ Token keys:', Object.keys(parsed).join(', '));
      console.log('→ Has accessToken:', !!parsed.accessToken);
      console.log('→ Instance:', parsed.instanceUrl);
      console.log('→ Account ID:', parsed.accountId);
    } catch { console.log('→ Token is not valid JSON'); }
  }

  // Also check all localStorage keys
  const allKeys = await page.evaluate(() => Object.keys(localStorage));
  console.log('→ All localStorage keys:', allKeys.join(', '));

  // ── 9. Check page state ──
  const pageText = await page.textContent('body');
  const hasError = pageText?.includes('cached data') || pageText?.includes('unavailable');
  const hasNoCasts = pageText?.includes('No casts found');
  const hasContent = pageText?.includes('boost') || pageText?.includes('like');
  console.log('→ Shows "cached data" error:', hasError);
  console.log('→ Shows "No casts found":', hasNoCasts);
  console.log('→ Shows feed content:', hasContent);

  // ── DUMP EVERYTHING ──
  console.log('\n========== CONSOLE LOGS ==========');
  for (const log of consoleLogs) {
    console.log(log);
  }

  console.log('\n========== NETWORK ERRORS ==========');
  if (networkErrors.length === 0) {
    console.log('(none)');
  } else {
    for (const err of networkErrors) {
      console.log(err);
    }
  }

  if (hasError) {
    console.log('\n→ DIAGNOSIS: Feed fetch failed after OAuth. Check network errors above.');
  }
});
