import { expect, request, test } from '@playwright/test';
import { signInAsDemo, trackConsoleErrors } from './helpers';

test.describe.configure({ mode: 'serial' });

const CABLE = {
  name: 'POS braided cable 1m',
  sku: 'POS-CBL-1M',
  barcode: '5012345678900',
  brand: 'Voltra',
  buyingPrice: 350,
  sellingPrice: 899,
  reorderLevel: 3,
};
const CHARGER = {
  name: 'POS wall charger 30W',
  sku: 'POS-CHG-30',
  barcode: '5012345678917',
  brand: 'Ankora',
  buyingPrice: 1200,
  sellingPrice: 2499,
  reorderLevel: 2,
};

let admin;
const ids = {};

/** Admin API session for setting up products and checking stock. */
test.beforeAll(async ({ baseURL }) => {
  admin = await request.newContext({ baseURL });
  await admin.post('/api/v1/auth/demo', { data: { role: 'admin' } });
  const category = await admin.post('/api/v1/categories', { data: { name: 'POS test' } });
  const categoryId = (await category.json()).data.id;
  for (const [key, product] of Object.entries({ CABLE, CHARGER })) {
    const res = await admin.post('/api/v1/products', {
      data: { ...product, category: categoryId },
    });
    ids[key] = (await res.json()).data.id;
  }
  await admin.post('/api/v1/stock/receipts', {
    data: {
      supplier: 'POS test supplier',
      lines: [
        { product: ids.CABLE, quantity: 10, unitCost: 350 },
        { product: ids.CHARGER, quantity: 2, unitCost: 1200 },
      ],
    },
  });
});

test.afterAll(() => admin?.dispose());

const stockOf = async (id) => (await (await admin.get(`/api/v1/products/${id}`)).json()).data.stock;

test('staff scans a barcode, checks out with cash and sees the receipt', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await signInAsDemo(page, 'staff');
  await expect(page).toHaveURL(/\/pos$/);

  // A scanner types into the focused search box and presses Enter.
  const search = page.getByRole('searchbox', { name: 'Scan a barcode or search products' });
  await expect(search).toBeFocused();
  await page.keyboard.type(CABLE.barcode);
  await page.keyboard.press('Enter');

  const cart = page.getByRole('list', { name: 'Cart items' });
  const quantity = cart.getByRole('textbox', { name: `Quantity of ${CABLE.name}` });
  await expect(quantity).toHaveValue('1');
  await expect(search).toHaveValue('');

  // Scanning again adds one more; "+" adds another from the keyboard.
  await page.keyboard.type(CABLE.barcode);
  await page.keyboard.press('Enter');
  await expect(quantity).toHaveValue('2');
  await page.keyboard.press('+');
  await expect(quantity).toHaveValue('3');

  // An unknown barcode is reported, not guessed.
  await page.keyboard.type('4000000000000');
  await page.keyboard.press('Enter');
  await expect(page.getByText('No product with barcode “4000000000000”.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(search).toHaveValue('');

  const sale = page.getByRole('region', { name: 'Current sale' });
  await expect(sale.getByText('$26.97').first()).toBeVisible();

  // F9 opens checkout. Cash: $30 received, $3.03 change.
  await page.keyboard.press('F9');
  const checkout = page.getByRole('dialog', { name: 'Take payment' });
  await expect(checkout.getByRole('radio', { name: 'Cash' })).toBeChecked();
  await checkout.getByRole('button', { name: '$30.00' }).click();
  await expect(checkout.getByText('Change due')).toBeVisible();
  await expect(checkout.getByText('$3.03')).toBeVisible();
  await checkout.getByRole('button', { name: 'Complete sale' }).click();

  // Receipt screen.
  await expect(page.getByRole('heading', { name: 'Sale complete' })).toBeVisible();
  await expect(page).toHaveURL(/\/pos\?sale=/);
  await expect(page.getByText(/^INV-\d{6}$/).first()).toBeVisible();
  await expect(page.getByText('Change due')).toBeVisible();
  const items = page.getByRole('list', { name: 'Items sold' });
  await expect(items).toContainText(CABLE.name);
  await expect(items).toContainText('3 × $8.99');

  expect(await stockOf(ids.CABLE)).toBe(7);

  // "New sale" has focus: Enter starts the next customer with an empty cart.
  const newSale = page.getByRole('button', { name: /New sale/ });
  await expect(newSale).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Scan a barcode or pick a product to start a sale.')).toBeVisible();
  await expect(search).toBeFocused();

  expect(errors).toEqual([]);
});

test('the cart survives a page refresh', async ({ page }) => {
  await signInAsDemo(page, 'staff');
  await page.keyboard.type(CHARGER.sku.toLowerCase());
  await page.keyboard.press('Enter');
  const quantity = page.getByRole('textbox', { name: `Quantity of ${CHARGER.name}` });
  await expect(quantity).toHaveValue('1');

  await page.reload();
  await expect(quantity).toHaveValue('1');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.getByRole('button', { name: 'Clear sale' }).click();
  await expect(quantity).toHaveCount(0);
});

test('stock limits, discounts and card payment', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await signInAsDemo(page, 'staff');

  // Only 2 chargers in stock: a third scan is refused.
  for (let i = 0; i < 3; i += 1) {
    await page.keyboard.type(CHARGER.barcode);
    await page.keyboard.press('Enter');
  }
  await expect(page.getByText(`All 2 of “${CHARGER.name}” are already in the cart.`)).toBeVisible();
  await expect(page.getByRole('textbox', { name: `Quantity of ${CHARGER.name}` })).toHaveValue('2');

  // Pick by name from the results grid.
  await page.keyboard.type('braided');
  await page.getByRole('button', { name: new RegExp(`^Add ${CABLE.name}`) }).click();

  // F4: 10% off the sale. 2 × 24.99 + 8.99 = 58.97 → 53.07.
  await page.keyboard.press('F4');
  const discount = page.getByRole('dialog', { name: 'Discount on this sale' });
  await discount.getByRole('button', { name: '10%' }).click();
  await discount.getByRole('button', { name: 'Apply' }).click();
  const sale = page.getByRole('region', { name: 'Current sale' });
  await expect(sale.getByText('Sale discount (10%)')).toBeVisible();
  await expect(sale.getByRole('button', { name: /Charge \$53\.07/ })).toBeVisible();

  await sale.getByRole('button', { name: /Charge/ }).click();
  const checkout = page.getByRole('dialog', { name: 'Take payment' });
  await checkout.getByRole('radio', { name: 'Card' }).click();
  await checkout.getByRole('button', { name: 'Complete sale' }).click();
  await expect(page.getByRole('heading', { name: 'Sale complete' })).toBeVisible();
  await expect(page.getByText('$53.07 by card')).toBeVisible();

  expect(await stockOf(ids.CHARGER)).toBe(0);

  // Scanning on the receipt screen starts the next sale without losing a character.
  await page.keyboard.type(CABLE.barcode);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: `Quantity of ${CABLE.name}` })).toHaveValue('1');
  await expect(page).toHaveURL(/\/pos$/);
  expect(errors).toEqual([]);
});
