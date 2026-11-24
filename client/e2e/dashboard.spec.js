import { expect, request, test } from '@playwright/test';
import { signInAsDemo, trackConsoleErrors } from './helpers';

test.describe.configure({ mode: 'serial' });

const PRODUCT = {
  name: 'Live test earbuds',
  sku: 'LIVE-EAR-1',
  barcode: '5055443322110',
  brand: 'Sonaro',
  buyingPrice: 3000,
  sellingPrice: 7999,
  reorderLevel: 2,
};

let api;
let productId;

test.beforeAll(async ({ baseURL }) => {
  api = await request.newContext({ baseURL });
  await api.post('/api/v1/auth/demo', { data: { role: 'admin' } });
  const category = await api.post('/api/v1/categories', { data: { name: 'Live test' } });
  const product = await api.post('/api/v1/products', {
    data: { ...PRODUCT, category: (await category.json()).data.id },
  });
  productId = (await product.json()).data.id;
  await api.post('/api/v1/stock/receipts', {
    data: {
      supplier: 'Live test supplier',
      lines: [{ product: productId, quantity: 10, unitCost: 3000 }],
    },
  });
});

test.afterAll(() => api?.dispose());

const sellOne = async () => {
  const res = await api.post('/api/v1/sales', {
    data: { lines: [{ product: productId, quantity: 1 }], paymentMethod: 'card' },
  });
  return (await res.json()).data;
};

test('the dashboard updates live when a sale is made elsewhere', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await signInAsDemo(page, 'admin');
  await expect(page.getByRole('status').filter({ hasText: 'Live' })).toBeVisible();

  const kpis = page.getByRole('region', { name: 'Today' });
  // The number counts up on screen; data-value holds the final figure.
  const count = kpis
    .locator('div')
    .filter({ hasText: 'Number of sales' })
    .first()
    .locator('[data-value]')
    .first();
  const before = Number(await count.getAttribute('data-value'));

  // Another till sells: no reload here.
  const sale = await sellOne();
  const recent = page.getByRole('link', { name: new RegExp(sale.invoiceNo) });
  await expect(recent).toBeVisible();
  await expect(count).toHaveAttribute('data-value', String(before + 1));
  await expect(count).toHaveText(String(before + 1));

  // The chart switches to months.
  await page.getByRole('radio', { name: '12 months' }).click();
  await expect(page.getByText('Last 12 months')).toBeVisible();

  expect(errors).toEqual([]);
});

test('stock on the till updates live', async ({ page }) => {
  await signInAsDemo(page, 'staff');
  await page.keyboard.type('live test');
  const card = page.getByRole('button', { name: new RegExp(`^Add ${PRODUCT.name}`) });
  const stockText = async () => (await card.textContent()).match(/(\d+) (in stock|left)/)?.[1];
  const before = Number(await stockText());

  await sellOne();
  await expect.poll(async () => Number(await stockText())).toBe(before - 1);
});

test('reports show the sales and export to Excel', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await signInAsDemo(page, 'admin');
  await page.goto('/reports');

  const table = page.getByRole('table', { name: 'Sales by day' });
  await expect(table).toBeVisible();
  await expect(table.locator('tfoot')).toContainText('Total');

  const [salesFile] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export to Excel' }).click(),
  ]);
  expect(salesFile.suggestedFilename()).toMatch(
    /^sales-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.xlsx$/,
  );

  await page.getByRole('tab', { name: 'Products' }).click();
  const products = page.getByRole('table', { name: 'Product performance' });
  await expect(products.getByRole('row', { name: new RegExp(PRODUCT.name) })).toBeVisible();

  // Sort by profit, then filter.
  await products.getByRole('button', { name: 'Profit' }).click();
  await expect(page).toHaveURL(/sort=-profit/);
  await page.getByRole('searchbox', { name: 'Filter products' }).fill('live test');
  await expect(products.locator('tbody tr')).toHaveCount(1);

  const [productsFile] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export to Excel' }).click(),
  ]);
  expect(productsFile.suggestedFilename()).toMatch(/^products-.*\.xlsx$/);

  expect(errors).toEqual([]);
});
