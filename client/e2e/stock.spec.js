import { expect, test } from '@playwright/test';
import { signInAsDemo, trackConsoleErrors } from './helpers';

test.describe.configure({ mode: 'serial' });

const PRODUCT = {
  name: 'Stock test earbuds',
  sku: 'STK-EAR-1',
  barcode: '4006381333931',
  brand: 'Sonaro',
  buyingPrice: 3400,
  sellingPrice: 5999,
  reorderLevel: 5,
};

test('admin receives a delivery by scanning barcodes', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await signInAsDemo(page, 'admin');

  // Set up the product through the API (same cookies as the page).
  const category = await page.request.post('/api/v1/categories', { data: { name: 'Earbuds' } });
  const categoryId = (await category.json()).data.id;
  await page.request.post('/api/v1/products', { data: { ...PRODUCT, category: categoryId } });

  await page.goto('/stock');
  await page.getByRole('button', { name: 'Receive stock' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Receive stock' });
  await dialog.getByRole('textbox', { name: 'Supplier', exact: true }).fill('Sonaro Distribution');
  await dialog.getByRole('textbox', { name: 'Supplier reference' }).fill('DN-2231');

  // A scanner types the code and presses Enter. Scanning twice adds one more.
  const scan = dialog.getByRole('combobox', { name: 'Search products' });
  await scan.fill(PRODUCT.barcode);
  await scan.press('Enter');
  await expect(dialog.getByText(PRODUCT.name)).toBeVisible();
  await scan.fill(PRODUCT.barcode);
  await scan.press('Enter');
  const qty = dialog.getByRole('textbox', { name: `Quantity of ${PRODUCT.name}` });
  await expect(qty).toHaveValue('2');

  await qty.fill('12');
  await dialog.getByRole('textbox', { name: `Unit cost of ${PRODUCT.name}` }).fill('32.50');
  await expect(dialog.getByText('$390.00').first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Receive stock' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Received 12 items')).toBeVisible();

  const row = page.getByRole('row', { name: new RegExp(PRODUCT.name) }).first();
  await expect(row).toContainText('Stock in');
  await expect(row).toContainText('+12');
  await expect(row).toContainText('$32.50');
  await expect(row).toContainText('SI-');

  expect(errors).toEqual([]);
});

test('admin adjusts damaged stock and it shows as low', async ({ page }) => {
  await signInAsDemo(page, 'admin');
  await page.goto('/stock');
  await page.getByRole('button', { name: 'Adjust stock' }).click();
  const dialog = page.getByRole('dialog', { name: 'Adjust stock' });

  await dialog.getByRole('combobox', { name: 'Search products' }).fill('stock test ear');
  await page.getByRole('option', { name: new RegExp(PRODUCT.name) }).click();
  await dialog.getByRole('radio', { name: /Damaged/ }).click();
  await dialog.getByRole('textbox', { name: 'Quantity to remove' }).fill('9');
  await expect(dialog.getByText('−9').or(dialog.getByText('-9'))).toBeVisible();

  // Removing more than is in stock is refused in place.
  await dialog.getByRole('textbox', { name: 'Quantity to remove' }).fill('20');
  await expect(dialog.getByText('More than in stock')).toBeVisible();
  await dialog.getByRole('button', { name: 'Adjust stock' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Only 12');

  await dialog.getByRole('textbox', { name: 'Quantity to remove' }).fill('9');
  await dialog.getByRole('textbox', { name: 'Note' }).fill('Water damage in transit');
  await dialog.getByRole('button', { name: 'Adjust stock' }).click();
  await expect(dialog).toBeHidden();

  const row = page.getByRole('row', { name: new RegExp(PRODUCT.name) }).first();
  await expect(row).toContainText('Adjustment');
  await expect(row).toContainText('−9');
  await expect(row).toContainText('Water damage in transit');

  // 3 left with a reorder level of 5: low stock, and the sidebar badge counts it.
  await page.getByRole('link', { name: 'Low stock' }).click();
  await expect(page).toHaveURL(/\/stock\/low$/);
  const lowTable = page.getByRole('table', { name: 'Low stock' });
  await expect(lowTable.getByRole('row', { name: new RegExp(PRODUCT.name) })).toContainText('Low');
  await expect(page.getByLabel(/products low on stock/)).toBeVisible();
});

test('staff see the product’s stock history', async ({ page }) => {
  await signInAsDemo(page, 'staff');
  await page.goto('/products');
  await page.getByRole('row', { name: new RegExp(PRODUCT.name) }).click();
  const drawer = page.getByRole('dialog', { name: PRODUCT.name });
  await drawer.getByRole('tab', { name: 'Stock movements' }).click();
  await expect(drawer.getByText('Stock in')).toBeVisible();
  await expect(drawer.getByText('Damaged')).toBeVisible();
  await expect(drawer.getByText('$32.50')).toHaveCount(0);
});
