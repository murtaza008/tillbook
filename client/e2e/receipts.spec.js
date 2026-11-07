import fs from 'node:fs';
import { expect, request, test } from '@playwright/test';
import { signInAsDemo, trackConsoleErrors } from './helpers';

test.describe.configure({ mode: 'serial' });

const PRODUCT = {
  name: 'Receipt test charger 20W',
  sku: 'RCP-CHG-20',
  barcode: '5098765432109',
  brand: 'Ankora',
  buyingPrice: 750,
  sellingPrice: 1799,
  reorderLevel: 2,
};

let admin;

test.beforeAll(async ({ baseURL }) => {
  admin = await request.newContext({ baseURL });
  await admin.post('/api/v1/auth/demo', { data: { role: 'admin' } });
  const category = await admin.post('/api/v1/categories', { data: { name: 'Receipt test' } });
  const categoryId = (await category.json()).data.id;
  const product = await admin.post('/api/v1/products', {
    data: { ...PRODUCT, category: categoryId },
  });
  await admin.post('/api/v1/stock/receipts', {
    data: {
      supplier: 'Receipt test supplier',
      lines: [{ product: (await product.json()).data.id, quantity: 20, unitCost: 750 }],
    },
  });
});

test.afterAll(() => admin?.dispose());

/** Sell two chargers for cash and land on the sale-complete screen. */
async function sellTwo(page) {
  await page.keyboard.type(PRODUCT.barcode);
  await page.keyboard.press('Enter');
  await page.keyboard.press('+');
  await page.keyboard.press('F9');
  const checkout = page.getByRole('dialog', { name: 'Take payment' });
  await checkout.getByRole('button', { name: '$40.00' }).click();
  await checkout.getByRole('button', { name: 'Complete sale' }).click();
  await expect(page.getByRole('heading', { name: 'Sale complete' })).toBeVisible();
  return (
    await page
      .getByText(/^INV-\d{6}$/)
      .first()
      .textContent()
  ).trim();
}

test('after a sale, staff download the A4 invoice and print the receipt', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await signInAsDemo(page, 'staff');
  const invoiceNo = await sellTwo(page);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Invoice PDF' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`${invoiceNo}.pdf`);
  const file = fs.readFileSync(await download.path());
  expect(file.subarray(0, 5).toString()).toBe('%PDF-');

  // Printing goes through a hidden frame; "New sale" keeps focus afterwards.
  await page.getByRole('button', { name: /Print receipt/ }).click();
  await expect(page.getByRole('button', { name: /Print receipt/ })).toBeEnabled();
  await expect(page.locator('#tillbook-print-frame')).toHaveCount(0, { timeout: 10_000 });

  expect(errors).toEqual([]);
});

test('the 80mm receipt page shows everything a receipt needs', async ({ page }) => {
  await signInAsDemo(page, 'staff');
  await sellTwo(page);
  const saleId = new URL(page.url()).searchParams.get('sale');

  await page.goto(`/print/receipt/${saleId}`);
  const receipt = page.getByRole('article', { name: /^Receipt INV-/ });
  await expect(receipt).toBeVisible();
  await expect(receipt.getByRole('heading', { name: 'Northside Electronics' })).toBeVisible();
  await expect(receipt).toContainText('Cashier');
  await expect(receipt).toContainText('Daniel Reyes');
  await expect(receipt).toContainText(PRODUCT.name);
  await expect(receipt).toContainText('2 x $17.99');
  await expect(receipt).toContainText('TOTAL');
  await expect(receipt).toContainText('$35.98');
  await expect(receipt).toContainText('Change');
  await expect(receipt).toContainText('$4.02');
  await expect(receipt).toContainText('Thank you for shopping with us.');

  // Exactly 80mm wide (≈302px at 96dpi).
  const box = await receipt.boundingBox();
  expect(Math.round(box.width)).toBe(302);

  // The paper is 80mm wide and exactly as long as the receipt.
  const css = await page.evaluate(() =>
    [...document.querySelectorAll('style')].map((s) => s.textContent).join('\n'),
  );
  const [, heightMm] = /size: 80mm (\d+)mm/.exec(css);
  const receiptMm = (await receipt.boundingBox()).height * (25.4 / 96);
  expect(Math.abs(Number(heightMm) - receiptMm)).toBeLessThan(3);

  // In print, only the receipt is on the page.
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'Print' })).toBeHidden();
  await expect(receipt).toBeVisible();
});
