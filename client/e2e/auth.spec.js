import { expect, test } from '@playwright/test';
import { signInAsDemo, signOut, trackConsoleErrors } from './helpers';

test.describe('authentication', () => {
  test('sends signed-out visitors to sign in and back where they were going', async ({ page }) => {
    await page.goto('/settings/users');
    await expect(page).toHaveURL(/\/login\?next=%2Fsettings%2Fusers$/);
    await page.getByRole('button', { name: /Try as Admin/ }).click();
    await expect(page).toHaveURL(/\/settings\/users$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  });

  test('shows a clear error for a wrong password', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('admin@demo.tillbook.app');
    await page.getByLabel('Password', { exact: true }).fill('not-the-password');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('validates fields before calling the server', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByText('Enter an email address')).toBeVisible();
    await expect(page.getByText('Enter your password')).toBeVisible();
  });

  test('staff land on POS and cannot reach admin pages', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    await signInAsDemo(page, 'staff');

    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'POS' })).toBeVisible();
    for (const hidden of ['Dashboard', 'Stock', 'Reports', 'Activity', 'Settings']) {
      await expect(nav.getByRole('link', { name: hidden })).toHaveCount(0);
    }

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/pos$/);
    await page.goto('/settings/users');
    await expect(page).toHaveURL(/\/pos$/);
    expect(errors).toEqual([]);
  });

  test('signs out and stays signed out', async ({ page }) => {
    await signInAsDemo(page, 'staff');
    await signOut(page);
    await page.goto('/pos');
    await expect(page).toHaveURL(/\/login\?next=%2Fpos$/);
  });
});

test.describe('users admin', () => {
  test('admin adds a user who can then sign in', async ({ page }) => {
    await signInAsDemo(page, 'admin');
    await page.goto('/settings/users');
    await expect(page.getByRole('cell', { name: /^Amira Khan/ })).toBeVisible();

    await page.getByRole('button', { name: 'Add user' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Add user' });
    await dialog.getByLabel('Name').fill('Priya Shah');
    await dialog.getByLabel('Email').fill('priya@northside.test');
    await dialog.getByRole('textbox', { name: 'Password', exact: true }).fill('welcome-123');
    await dialog.getByRole('button', { name: 'Add user' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole('cell', { name: /^Priya Shah/ })).toBeVisible();

    // New user signs in with email and password.
    await signOut(page);
    await page.getByLabel('Email').fill('priya@northside.test');
    await page.getByLabel('Password', { exact: true }).fill('welcome-123');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'POS' })).toBeVisible();
  });

  test('demo accounts are protected in the UI', async ({ page }) => {
    await signInAsDemo(page, 'admin');
    await page.goto('/settings/users');
    await expect(page.getByRole('button', { name: 'Actions for Daniel Reyes' })).toBeDisabled();
  });
});
