import { expect, test } from '@playwright/test';
import { signInAsDemo, trackConsoleErrors } from './helpers';

const CSV = [
  'Item Name,SKU,EAN,Category,Cost Price,Sale Price,Qty',
  'E2E Braided cable 2m,E2E-CBL-2M,0012345678905,E2E Cables,4.20,11.99,30',
  'E2E Braided cable copy,e2e-cbl-2m,,E2E Cables,4.20,11.99,5',
  'E2E Car charger 30W,E2E-CAR-30W,,E2E Chargers,6.00,15.49,12',
].join('\n');

test('import preview flags a duplicate SKU and imports the rest', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await signInAsDemo(page, 'admin');
  await page.goto('/products');
  await page.getByRole('link', { name: 'Import' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Import products' })).toBeVisible();

  const template = await page.request.get('/api/v1/import/template');
  expect(template.status()).toBe(200);

  await page.getByLabel('Choose a spreadsheet to import').setInputFiles({
    name: 'shop-stock.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(CSV),
  });

  // Columns were matched automatically from the headers.
  await expect(page.getByText(/3 product rows in/)).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Column for SKU' })).toContainText('SKU');
  await expect(page.getByRole('combobox', { name: 'Column for Cost' })).toContainText('Cost Price');
  await expect(page.getByRole('combobox', { name: 'Column for Barcode' })).toContainText('EAN');
  await page.getByRole('button', { name: 'Review rows' }).click();

  // The duplicate is flagged before anything is saved; the Problems tab opens first.
  const preview = page.getByRole('table', { name: 'Import preview' });
  await expect(preview.getByText('Duplicate SKU: also on row 2')).toBeVisible();
  await expect(page.getByText('1 row has problems and will be skipped')).toBeVisible();
  await expect(
    page.getByText(/new categories will be created: E2E Cables, E2E Chargers/),
  ).toBeVisible();

  await page.getByRole('radio', { name: /New/ }).click();
  await expect(preview.getByRole('row')).toHaveCount(3); // header + 2
  await expect(preview).toContainText('0012345678905');

  await page.getByRole('button', { name: 'Import 2 products' }).click();
  await expect(page.getByRole('heading', { name: /Import IMP-\d{6} is done/ })).toBeVisible();
  await expect(page.getByText('2 created · 0 updated · 1 skipped')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Skipped rows' })).toContainText('Duplicate SKU');

  await page.getByRole('link', { name: 'View products' }).click();
  await page.getByRole('searchbox', { name: 'Search products' }).fill('E2E Braided');
  const row = page.getByRole('row', { name: /E2E Braided cable 2m/ });
  await expect(row).toContainText('30');
  await expect(row).toContainText('$11.99');

  expect(errors).toEqual([]);
});
