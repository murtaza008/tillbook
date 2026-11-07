import { expect, request, test } from '@playwright/test';
import { signInAsDemo, trackConsoleErrors } from './helpers';

test.describe.configure({ mode: 'serial' });

const PRODUCT = {
  name: 'Customer test case',
  sku: 'CUS-CASE-1',
  barcode: '5099887766554',
  brand: 'Armorly',
  buyingPrice: 520,
  sellingPrice: 1999,
  reorderLevel: 2,
};

test.beforeAll(async ({ baseURL }) => {
  const admin = await request.newContext({ baseURL });
  await admin.post('/api/v1/auth/demo', { data: { role: 'admin' } });
  const category = await admin.post('/api/v1/categories', { data: { name: 'Customer test' } });
  const product = await admin.post('/api/v1/products', {
    data: { ...PRODUCT, category: (await category.json()).data.id },
  });
  await admin.post('/api/v1/stock/receipts', {
    data: {
      supplier: 'Customer test supplier',
      lines: [{ product: (await product.json()).data.id, quantity: 10, unitCost: 520 }],
    },
  });
  await admin.dispose();
});

test('staff add a customer, sell to them and see their history', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await signInAsDemo(page, 'staff');
  await page.goto('/customers');

  await page.getByRole('button', { name: 'Add customer' }).first().click();
  const form = page.getByRole('dialog', { name: 'Add customer' });
  await form.getByRole('textbox', { name: 'Name' }).fill('Hana Kobayashi');
  await form.getByRole('textbox', { name: 'Phone' }).fill('+1 (555) 014-7788');
  await form.getByRole('textbox', { name: 'Email' }).fill('hana@example.com');
  await form.getByRole('button', { name: 'Add customer' }).click();
  await expect(form).toBeHidden();

  const row = page.getByRole('row', { name: 'Open Hana Kobayashi' });
  await expect(row).toContainText('Never');
  await row.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Hana Kobayashi' })).toBeVisible();

  // Start a sale from their page: they're already on the cart at checkout.
  await page.getByRole('button', { name: 'Start a sale' }).click();
  await expect(page).toHaveURL(/\/pos$/);
  await page.keyboard.type(PRODUCT.barcode);
  await page.keyboard.press('Enter');
  await page.keyboard.press('+');
  await page.keyboard.press('F9');
  const checkout = page.getByRole('dialog', { name: 'Take payment' });
  await expect(checkout.getByText('Hana Kobayashi')).toBeVisible();
  await checkout.getByRole('radio', { name: 'Card' }).click();
  await checkout.getByRole('button', { name: 'Complete sale' }).click();
  await expect(page.getByRole('heading', { name: 'Sale complete' })).toBeVisible();

  // Their page now shows the visit and the invoice.
  await page.goto('/customers');
  await page.getByRole('row', { name: 'Open Hana Kobayashi' }).click();
  const stats = page.locator('dl').first();
  await expect(stats).toContainText('$39.98');
  await expect(stats).toContainText('2 items bought');
  await expect(page.getByRole('table', { name: 'Purchase history' })).toContainText('INV-');
  await expect(page.getByText(`× 2`)).toBeVisible();

  // Edit: add a note.
  await page.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit Hana Kobayashi' });
  await edit.getByRole('textbox', { name: 'Notes' }).fill('Collects phone cases');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByText('Collects phone cases')).toBeVisible();

  expect(errors).toEqual([]);
});

test('staff can’t delete; admins delete with undo and restore', async ({ page }) => {
  await signInAsDemo(page, 'staff');
  await page.goto('/customers');
  await page.getByRole('row', { name: 'Open Hana Kobayashi' }).click();
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);

  await page.getByRole('button', { name: /^Account menu for/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await signInAsDemo(page, 'admin');
  await page.goto('/customers');

  const row = page.getByRole('row', { name: 'Open Hana Kobayashi' });
  await row.getByRole('button', { name: 'Actions for Hana Kobayashi' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete customer' }).click();
  await expect(row).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('row', { name: 'Open Hana Kobayashi' })).toBeVisible();
});

test('the command palette finds a customer by phone digits', async ({ page }) => {
  await signInAsDemo(page, 'admin');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
  await page.keyboard.type('5550147788');
  await page.getByRole('option', { name: /Hana Kobayashi/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Hana Kobayashi' })).toBeVisible();
});
