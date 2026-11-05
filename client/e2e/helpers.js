import { expect } from '@playwright/test';

/** Sign in with the "Try as Admin/Staff" buttons and wait for the landing page. */
export async function signInAsDemo(page, role) {
  await page.goto('/login');
  await page
    .getByRole('button', { name: role === 'admin' ? /Try as Admin/ : /Try as Staff/ })
    .click();
  const heading = role === 'admin' ? 'Dashboard' : 'POS';
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
}

/** Sign out through the user menu in the top bar. */
export async function signOut(page) {
  await page.getByRole('button', { name: /^Account menu for/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
}

/** Fail the test on unexpected console errors. */
export function trackConsoleErrors(page) {
  const errors = [];
  page.on('console', (msg) => {
    // 401s from the session check before sign-in are expected.
    if (msg.type() === 'error' && !/status of 401/.test(msg.text())) errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}
