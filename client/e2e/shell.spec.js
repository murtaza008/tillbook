import { expect, test } from '@playwright/test';
import { signInAsDemo, trackConsoleErrors } from './helpers';

test.describe('app shell', () => {
  test('renders the sidebar and navigates between pages', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    await signInAsDemo(page, 'admin');

    const nav = page.getByRole('navigation', { name: 'Main' });
    await nav.getByRole('link', { name: 'Products', exact: true }).click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Products' })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('opens the command palette with Ctrl+K and jumps to a page', async ({ page }) => {
    await signInAsDemo(page, 'admin');
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
    await page.keyboard.type('stock');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/stock$/);
  });
});
