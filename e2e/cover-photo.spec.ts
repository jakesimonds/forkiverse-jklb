import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import {
  statusWithCoverPhoto,
  statusWithoutCoverPhoto,
} from './fixtures/cover-photo-fixtures';

/**
 * TASK-04: Cover photo / banner display tests
 *
 * Verifies:
 * 1. Post from user WITH cover photo → banner background visible
 * 2. Post from user WITHOUT cover photo → no banner element
 * 3. 'c' key toggles cover photo z-index (in front / behind post card)
 *
 * Uses route interception to inject fixture statuses so tests don't depend
 * on live feed content.
 */

const SCREENSHOT_DIR = './screenshots';

test.beforeAll(async () => {
  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }
});

test.describe.configure({ mode: 'serial' });

/**
 * Intercept the Mastodon public timeline API and return fixture statuses.
 * First status has a cover photo (Jazone), second does not (MattD).
 */
async function interceptFeedWithFixtures(page: import('@playwright/test').Page) {
  // Make Jazone's post a top-level post (the fixture is a reply, which gets filtered)
  const jazoneToplevel = {
    ...statusWithCoverPhoto,
    in_reply_to_id: null,
    in_reply_to_account_id: null,
  };

  await page.route('**/api/v1/timelines/public*', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([jazoneToplevel, statusWithoutCoverPhoto]),
    });
  });
}

/**
 * Navigate past pre-feed screens (section card, tutorial) to reach posts.
 * Presses 'j' until an article[data-post-uri] element appears.
 */
async function navigateToFirstPost(page: import('@playwright/test').Page) {
  // Dismiss any modals
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  // Press j up to 5 times to get through section cards / tutorial
  for (let i = 0; i < 5; i++) {
    const postCard = page.locator('article[data-post-uri]');
    if ((await postCard.count()) > 0) break;
    await page.keyboard.press('j');
    await page.waitForTimeout(800);
  }

  // Wait for the post card to be visible
  await expect(page.locator('article[data-post-uri]').first()).toBeVisible({ timeout: 5000 });
}

test.describe('Cover Photo Display', () => {
  test('post with cover photo shows banner background', async ({ page }) => {
    await interceptFeedWithFixtures(page);

    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    await navigateToFirstPost(page);

    // First post should be Jazone (has cover photo).
    // The cover photo renders as a div with background-image inline style.
    const coverPhotoDiv = page.locator('div[style*="background-image"]').first();
    await expect(coverPhotoDiv).toBeVisible();

    // Verify the background image URL matches Jazone's header
    const style = await coverPhotoDiv.getAttribute('style');
    expect(style).toContain(statusWithCoverPhoto.account.header);

    // Default state: cover photo is behind (opacity-40, z-0)
    const classes = await coverPhotoDiv.getAttribute('class');
    expect(classes).toContain('opacity-40');
    expect(classes).toContain('z-0');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'cover-photo-with-banner.png'),
      fullPage: false,
    });
  });

  test('post without cover photo has no banner element', async ({ page }) => {
    await interceptFeedWithFixtures(page);

    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    await navigateToFirstPost(page);

    // Navigate to the second post (MattD — no cover photo)
    await page.keyboard.press('j');
    await page.waitForTimeout(1000);

    // There should be no background-image div for this post
    // (MattD's header is missing.png which gets filtered out)
    const coverPhotoDivs = page.locator('div[style*="background-image"]');
    const count = await coverPhotoDivs.count();
    expect(count).toBe(0);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'cover-photo-without-banner.png'),
      fullPage: false,
    });
  });

  test('c key toggles cover photo in front and behind', async ({ page }) => {
    await interceptFeedWithFixtures(page);

    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    await navigateToFirstPost(page);

    // First post (Jazone) has cover photo — starts behind
    const coverPhotoDiv = page.locator('div[style*="background-image"]').first();
    await expect(coverPhotoDiv).toBeVisible();

    // Verify initial state: behind (opacity-40, z-0)
    let classes = await coverPhotoDiv.getAttribute('class');
    expect(classes).toContain('opacity-40');
    expect(classes).toContain('z-0');

    // Press 'c' to toggle cover photo to front
    await page.keyboard.press('c');
    await page.waitForTimeout(500);

    // Now should be in front (opacity-100, z-20)
    classes = await coverPhotoDiv.getAttribute('class');
    expect(classes).toContain('opacity-100');
    expect(classes).toContain('z-20');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'cover-photo-in-front.png'),
      fullPage: false,
    });

    // Press 'c' again to toggle back behind
    await page.keyboard.press('c');
    await page.waitForTimeout(500);

    classes = await coverPhotoDiv.getAttribute('class');
    expect(classes).toContain('opacity-40');
    expect(classes).toContain('z-0');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'cover-photo-behind.png'),
      fullPage: false,
    });
  });
});
