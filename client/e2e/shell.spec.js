import { expect, test } from '@playwright/test';

test.describe('app shell', () => {
  test('renders the sidebar and navigates between pages', async ({ page }) => {
    const errors = [];
    page.on('console', (msg) => {
      // The API is not running in this smoke test, so health-check network errors are expected.
      if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
        errors.push(msg.text());
      }
    });

    await page.goto('/dashboard');
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();

    await nav.getByRole('link', { name: 'Products' }).click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Products' })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('opens the command palette with Ctrl+K and jumps to a page', async ({ page }) => {
    await page.goto('/dashboard');
    // The shell is a lazy chunk; wait for it before using its shortcuts.
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
    await page.keyboard.press('Control+k');
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    await expect(palette).toBeVisible();
    await page.keyboard.type('stock');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/stock$/);
  });
});
