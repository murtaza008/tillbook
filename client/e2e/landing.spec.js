import { expect, test } from '@playwright/test';
import { trackConsoleErrors } from './helpers';

test('the landing page explains the app and opens the demo', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await page.goto('/');
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Inventory and checkout for small shops, in one place',
    }),
  ).toBeVisible();

  // Real screenshots, each with a description, none broken.
  const images = page.getByRole('img');
  await expect(images).toHaveCount(5);
  for (const img of await images.all()) {
    await img.scrollIntoViewIfNeeded();
    expect((await img.getAttribute('alt')).length).toBeGreaterThan(20);
    await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
  for (const title of [
    'Checkout that keeps up with the queue',
    'Stock counts you can trust',
    'Returns that add up',
    'Profit, not just takings',
  ]) {
    await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible();
  }
  await expect(page.getByText('A portfolio project.')).toBeVisible();
  await expect(
    page.getByText('Built with React, Node.js, Express, MongoDB and Socket.IO.'),
  ).toBeVisible();

  // One click into the demo.
  await page.getByRole('button', { name: 'Try as Staff' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'POS' })).toBeVisible();

  // Signed in, the landing page offers the way back in.
  await page.goto('/');
  await page.getByRole('link', { name: 'Open Tillbook' }).click();
  await expect(page).toHaveURL(/\/pos$/);
  expect(errors).toEqual([]);
});
