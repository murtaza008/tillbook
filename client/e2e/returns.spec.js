import { expect, request, test } from '@playwright/test';
import { signInAsDemo, trackConsoleErrors } from './helpers';

test.describe.configure({ mode: 'serial' });

const PRODUCT = {
  name: 'Return test power bank 10k',
  sku: 'RET-PB-10K',
  barcode: '5011223344556',
  brand: 'Nexcell',
  buyingPrice: 1800,
  sellingPrice: 2999,
  reorderLevel: 2,
};

let admin;
let productId;
let sale;

test.beforeAll(async ({ baseURL }) => {
  admin = await request.newContext({ baseURL });
  await admin.post('/api/v1/auth/demo', { data: { role: 'admin' } });
  const category = await admin.post('/api/v1/categories', { data: { name: 'Return test' } });
  const product = await admin.post('/api/v1/products', {
    data: { ...PRODUCT, category: (await category.json()).data.id },
  });
  productId = (await product.json()).data.id;
  await admin.post('/api/v1/stock/receipts', {
    data: {
      supplier: 'Return test supplier',
      lines: [{ product: productId, quantity: 10, unitCost: 1800 }],
    },
  });
  const res = await admin.post('/api/v1/sales', {
    data: { lines: [{ product: productId, quantity: 3 }], paymentMethod: 'card' },
  });
  sale = (await res.json()).data;
});

test.afterAll(() => admin?.dispose());

const stock = async () =>
  (await (await admin.get(`/api/v1/products/${productId}`)).json()).data.stock;

test('admin processes a return and stock goes back up', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  expect(await stock()).toBe(7);
  await signInAsDemo(page, 'admin');

  // Start from the receipt number, as at the counter.
  await page.goto('/returns');
  await page.getByRole('button', { name: 'New return' }).first().click();
  const find = page.getByRole('dialog', { name: 'New return' });
  await find
    .getByRole('textbox', { name: 'Invoice number' })
    .fill(String(Number(sale.invoiceNo.slice(4))));
  await find.getByRole('button', { name: 'Find invoice' }).click();

  await expect(page).toHaveURL(new RegExp(`/sales/${sale.id}`));
  const dialog = page.getByRole('dialog', { name: `Return items from ${sale.invoiceNo}` });
  await expect(dialog).toBeVisible();

  // Two of the three units come back. Can't go past what was sold.
  const qty = dialog.getByRole('textbox', { name: `Quantity of ${PRODUCT.name} to return` });
  await dialog
    .getByRole('button', { name: `Increase Quantity of ${PRODUCT.name} to return` })
    .click();
  await qty.fill('9');
  await qty.press('Enter');
  await expect(qty).toHaveValue('3');
  await qty.fill('2');
  await qty.press('Enter');

  await dialog.getByRole('button', { name: /^Refund/ }).click();
  await expect(dialog.getByRole('alert').filter({ hasText: 'Choose a reason' })).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Reason' }).click();
  await page.getByRole('option', { name: 'Faulty or damaged' }).click();
  await dialog.getByRole('radio', { name: 'Cash' }).click();
  await dialog.getByRole('button', { name: 'Refund $59.98' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/^RET-\d{6} saved$/)).toBeVisible();

  expect(await stock()).toBe(9);

  // The invoice shows what happened.
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Partly returned');
  const returnsCard = page.getByText(/^RET-\d{6}$/).first();
  await expect(returnsCard).toBeVisible();
  await expect(page.getByText('2 × Return test power bank 10k')).toBeVisible();
  await expect(page.getByText('Kept')).toBeVisible();

  // And it's on the Returns page.
  await page.goto('/returns');
  const row = page.getByRole('row', { name: new RegExp(sale.invoiceNo) });
  await expect(row).toContainText('Faulty or damaged');
  await expect(row).toContainText('$59.98');

  expect(errors).toEqual([]);
});

test('staff return the last unit; the invoice is then fully returned', async ({ page }) => {
  await signInAsDemo(page, 'staff');
  await page.goto(`/sales/${sale.id}`);
  await expect(page.getByRole('columnheader', { name: 'Profit' })).toHaveCount(0);
  await expect(page.getByText('Cost of goods')).toHaveCount(0);

  await page.getByRole('button', { name: 'Return items' }).click();
  const dialog = page.getByRole('dialog', { name: `Return items from ${sale.invoiceNo}` });
  await dialog.getByRole('button', { name: 'Return everything' }).click();
  await dialog.getByRole('combobox', { name: 'Reason' }).click();
  await page.getByRole('option', { name: 'Other' }).click();
  await dialog.getByRole('button', { name: /^Refund/ }).click();
  await expect(dialog.getByText('Say why the items came back')).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Note' }).fill('Duplicate gift');
  await dialog.getByRole('button', { name: 'Refund $29.99' }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Returned');
  await expect(page.getByRole('button', { name: 'Return items' })).toBeDisabled();
  expect(await stock()).toBe(10);

  // Sales list: filter by status, open the invoice from the row.
  await page.goto('/sales');
  await page.getByRole('combobox', { name: 'Filter by status' }).click();
  await page.getByRole('option', { name: 'Returned', exact: true }).click();
  await page.getByRole('row', { name: `Open ${sale.invoiceNo}` }).click();
  await expect(page).toHaveURL(new RegExp(`/sales/${sale.id}`));
});

test('the command palette finds an invoice by number', async ({ page }) => {
  await signInAsDemo(page, 'staff');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
  await page.keyboard.type(sale.invoiceNo);
  await page.getByRole('option', { name: new RegExp(sale.invoiceNo) }).click();
  await expect(page).toHaveURL(new RegExp(`/sales/${sale.id}`));
});
