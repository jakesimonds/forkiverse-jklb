import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

/**
 * TASK-26: Verify dev server and visual inspection
 * Captures screenshots of unauthenticated fixture-loaded feed.
 */

const SCREENSHOT_DIR = './screenshots';

test.beforeAll(async () => {
  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }
});

test.describe.configure({ mode: 'serial' });

test.describe('Forkiverse Feed Verification', () => {
  test('feed loads with fixture data and renders posts', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', msg => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(3000);

    // Screenshot: initial load
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'fv-initial-load.png'),
      fullPage: true,
    });

    // Check that we have some content visible (articles or post elements)
    const bodyText = await page.textContent('body');
    console.log('Page has content:', (bodyText?.length ?? 0) > 100);

    // Log console errors for diagnosis
    if (consoleErrors.length > 0) {
      console.log('Console errors:', consoleErrors.slice(0, 5));
    }
  });

  test('J/K navigation works between posts', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(3000);

    // Dismiss any modals
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // Screenshot post 1 (initial)
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'fv-post-1.png'),
      fullPage: true,
    });

    // Navigate forward with J (next) — may go through tutorial first
    await page.keyboard.press('j');
    await page.waitForTimeout(1000);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'fv-nav-j1.png'),
      fullPage: true,
    });

    // Press J again to advance past tutorial if shown
    await page.keyboard.press('j');
    await page.waitForTimeout(1000);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'fv-nav-j2.png'),
      fullPage: true,
    });

    // Press J again to get to next post
    await page.keyboard.press('j');
    await page.waitForTimeout(1000);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'fv-nav-j3.png'),
      fullPage: true,
    });

    // Navigate back with K (prev)
    await page.keyboard.press('k');
    await page.waitForTimeout(1000);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'fv-nav-back.png'),
      fullPage: true,
    });
  });

  test('hotkeys panel opens with Space', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(3000);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);

    await page.keyboard.press(' ');
    await page.waitForTimeout(500);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'fv-hotkeys.png'),
      fullPage: true,
    });
  });

  test('capture multiple post types for visual review', async ({ page }) => {
    test.setTimeout(60000);

    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(3000);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);

    // Press J a few times to get past tutorial/middle-card into feed
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('j');
      await page.waitForTimeout(500);
    }

    // Now navigate through 10 posts using J (next) to see different content types
    for (let i = 1; i <= 10; i++) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `fv-browse-${i}.png`),
        fullPage: false,
      });

      await page.keyboard.press('j');
      await page.waitForTimeout(800);
    }
  });
});
