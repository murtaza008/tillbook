import { expect, test } from '@playwright/test';
import { trackConsoleErrors } from './helpers';

test('the landing page tells the story and opens the demo', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = trackConsoleErrors(page);
  await page.goto('/');
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: /Run the till\.\s+Trust the stock\.\s+Know the profit\./,
    }),
  ).toBeVisible();

  // The four steps of the scroll story.
  for (const title of [
    'Scan it and it’s in the cart',
    'Take the money, print the receipt',
    'Stock that counts itself',
    'Profit you can believe',
  ]) {
    const heading = page.getByRole('heading', { level: 2, name: title });
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toBeVisible();
  }

  // Real screenshots behind tabs, each described and loaded.
  const tabs = page.getByRole('tablist', { name: 'Screens' }).getByRole('tab');
  await expect(tabs).toHaveCount(5);
  for (const tab of await tabs.all()) {
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    const img = page.getByRole('tabpanel').getByRole('img');
    await expect(img).toHaveCount(1);
    expect((await img.getAttribute('alt')).length).toBeGreaterThan(20);
    await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
  }

  for (const title of [
    'Staff see prices, never cost',
    'Every unit has a paper trail',
    'Returns that add up',
  ]) {
    await expect(page.getByRole('heading', { level: 3, name: title })).toBeAttached();
  }
  await expect(page.getByText('A portfolio project.')).toBeAttached();

  // One click into the demo.
  await page.getByRole('button', { name: 'Try as Staff' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'POS' })).toBeVisible();

  // Signed in, the landing page offers the way back in.
  await page.goto('/');
  await page.getByRole('link', { name: 'Open Tillbook' }).click();
  await expect(page).toHaveURL(/\/pos$/);
  expect(errors).toEqual([]);
});
