import { expect, request, test } from '@playwright/test';
import { signInAsDemo, trackConsoleErrors } from './helpers';

test.describe.configure({ mode: 'serial' });

// 1×1 PNG (the same one the server tests embed in a PDF).
const LOGO = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

let api;
let original;

test.beforeAll(async ({ baseURL }) => {
  api = await request.newContext({ baseURL });
  await api.post('/api/v1/auth/demo', { data: { role: 'admin' } });
  original = (await (await api.get('/api/v1/settings')).json()).data;
  // A priced, stocked product: the currency rule only bites once prices exist.
  const category = await api.post('/api/v1/categories', { data: { name: 'Settings test' } });
  const product = await api.post('/api/v1/products', {
    data: {
      name: 'Settings test cable',
      sku: 'SET-CBL-1',
      brand: 'Voltra',
      category: (await category.json()).data.id,
      buyingPrice: 300,
      sellingPrice: 899,
      reorderLevel: 2,
    },
  });
  await api.post('/api/v1/stock/receipts', {
    data: {
      supplier: 'Settings test',
      lines: [{ product: (await product.json()).data.id, quantity: 5, unitCost: 300 }],
    },
  });
});

// The e2e database is shared by every spec: put the shop back as it was.
test.afterAll(async () => {
  await api.patch('/api/v1/settings', {
    data: {
      shopName: original.shopName,
      address: original.address,
      phone: original.phone,
      logoUrl: original.logoUrl,
      currency: original.currency,
      taxRate: original.taxRate,
      receiptFooter: original.receiptFooter,
    },
  });
  await api.dispose();
});

test('admin changes shop settings and they show up everywhere', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await signInAsDemo(page, 'admin');
  await page.goto('/settings');

  const name = page.getByRole('textbox', { name: 'Shop name' });
  await name.fill('Northside Electronics & Repairs');
  await page.getByRole('textbox', { name: 'Address' }).fill('214 Market Street\nSpringfield, IL');
  await page.getByRole('textbox', { name: 'Footer text' }).fill('Returns within 14 days.');
  await page.getByLabel('Choose a logo image').setInputFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: LOGO,
  });
  await expect(page.getByRole('img', { name: 'Shop logo' })).toBeVisible();

  // The receipt preview follows the form as you type.
  const preview = page.getByRole('complementary', { name: 'Receipt preview' });
  await expect(
    preview.getByRole('heading', { name: 'Northside Electronics & Repairs' }),
  ).toBeVisible();
  await expect(preview).toContainText('Returns within 14 days.');

  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Settings saved')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();

  // The sidebar uses the new name.
  await expect(page.getByRole('complementary').filter({ hasText: 'Tillbook' })).toContainText(
    'Northside Electronics & Repairs',
  );

  // The activity log has the change, with before and after.
  await page.goto('/activity');
  await page.getByRole('combobox', { name: 'Filter by type' }).click();
  await page.getByRole('option', { name: 'Settings' }).click();
  await page
    .getByRole('row', { name: /Updated Settings Shop settings/ })
    .first()
    .click();
  const drawer = page.getByRole('dialog', { name: 'Updated settings' });
  const changes = drawer.getByRole('table', { name: 'Changes' });
  await expect(changes.getByRole('row', { name: /Shop name/ })).toContainText(
    'Northside Electronics & Repairs',
  );
  await expect(changes.getByRole('row', { name: /Logo/ })).toContainText('Logo set');

  expect(errors).toEqual([]);
});

test('unsaved changes are kept unless you choose to leave', async ({ page }) => {
  await signInAsDemo(page, 'admin');
  await page.goto('/settings');
  await page.getByRole('textbox', { name: 'Phone' }).fill('(217) 555-0142');
  await expect(page.getByText('You have unsaved changes.')).toBeVisible();

  await page.getByRole('link', { name: 'Products', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: 'Leave without saving?' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('textbox', { name: 'Phone' })).toHaveValue('(217) 555-0142');

  await page.getByRole('button', { name: 'Discard' }).click();
  await page.getByRole('link', { name: 'Products', exact: true }).click();
  await expect(page).toHaveURL(/\/products/);
});

test('tax and currency changes apply to the till; mismatched decimals are refused', async ({
  page,
}) => {
  await signInAsDemo(page, 'admin');
  await page.goto('/settings');

  await page.getByRole('textbox', { name: 'Tax rate' }).fill('8.25');
  await page.getByRole('combobox', { name: 'Currency' }).click();
  await page.getByRole('option', { name: 'JPY · Japanese yen' }).click();
  await expect(page.getByText(/different number of decimals/)).toBeVisible();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Needs 2 decimal places')).toBeVisible();

  await page.getByRole('combobox', { name: 'Currency' }).click();
  await page.getByRole('option', { name: 'EUR · Euro' }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Settings saved')).toBeVisible();

  // Euro prices and a tax line at the till.
  await page.goto('/pos');
  const firstCard = page.getByRole('list', { name: 'Products' }).getByRole('button').first();
  await expect(firstCard).toContainText('€');
  await firstCard.click();
  await expect(page.getByRole('region', { name: 'Current sale' })).toContainText('Tax (8.25%)');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.getByRole('button', { name: 'Clear sale' }).click();
});
