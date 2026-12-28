import { expect, test } from '@playwright/test';
import { signInAsDemo } from './helpers';

// The narrowest common phone. A page wider than this gets zoomed out and cut off.
test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

/** How many pixels the page, and the app's scrolling area, are wider than the screen. */
const overflow = (page) =>
  page.evaluate(() => {
    const root = document.documentElement;
    const main = document.getElementById('main');
    return {
      page: root.scrollWidth - root.clientWidth,
      main: main ? main.scrollWidth - main.clientWidth : 0,
    };
  });

test('the landing page fits a phone', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeInViewport({ ratio: 1 });
  expect(await overflow(page)).toEqual({ page: 0, main: 0 });
});

test('every admin page fits a phone', async ({ page }) => {
  test.setTimeout(120_000);
  await signInAsDemo(page, 'admin');
  for (const path of [
    '/dashboard',
    '/pos',
    '/sales',
    '/returns',
    '/products',
    '/customers',
    '/stock',
    '/reports',
    '/activity',
    '/settings',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /account menu$/ })).toBeInViewport({ ratio: 1 });
    await page.waitForLoadState('networkidle');
    expect(await overflow(page), path).toEqual({ page: 0, main: 0 });
  }
});
