import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, request, test } from '@playwright/test';
import sharp from 'sharp';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/screenshots');
const WIDTHS = [800, 1600];

/** Save the current view as screenshots/<name>-<theme>-800.webp and -1600.webp. */
async function capture(page, name, theme) {
  await page.waitForTimeout(1800); // let charts draw in and numbers finish counting
  const png = await page.screenshot({ animations: 'disabled', caret: 'hide' });
  fs.mkdirSync(OUT, { recursive: true });
  for (const width of WIDTHS) {
    await sharp(png)
      .resize({ width })
      .webp({ quality: 78, effort: 6 })
      .toFile(path.join(OUT, `${name}-${theme}-${width}.webp`));
  }
}

async function signIn(page, role) {
  await page.goto('/login');
  await page
    .getByRole('button', { name: role === 'admin' ? /Try as Admin/ : /Try as Staff/ })
    .click();
  await expect(
    page.getByRole('heading', { level: 1, name: role === 'admin' ? 'Dashboard' : 'POS' }),
  ).toBeVisible();
}

test('landing page screenshots', async ({ browser, baseURL }) => {
  test.setTimeout(480_000);
  // The API loads the demo shop after it starts listening: wait until it's there.
  const api = await request.newContext({ baseURL });
  await api.post('/api/v1/auth/demo', { data: { role: 'admin' } });
  await expect
    .poll(async () => (await (await api.get('/api/v1/sales?limit=1')).json()).total ?? 0, {
      timeout: 120_000,
    })
    .toBeGreaterThan(1000);

  // Every screen in both themes: the landing page shows the one matching the visitor's.
  for (const theme of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
      baseURL,
    });
    await context.addInitScript((t) => localStorage.setItem('tillbook:theme', t), theme);
    const page = await context.newPage();
    await captureAll(page, api, theme);
    await context.close();
  }
  await api.dispose();
});

async function captureAll(page, api, theme) {
  // Dashboard.
  await signIn(page, 'admin');
  await expect(page.locator('.recharts-bar-rectangle').first()).toBeVisible();
  await capture(page, 'dashboard', theme);

  // Inventory: the product list.
  await page.goto('/products');
  await expect(page.getByRole('table', { name: 'Products' })).toBeVisible();
  await capture(page, 'inventory', theme);

  // Returns: a partly returned invoice with the return dialog open.
  await page.goto('/sales?status=partially_returned');
  await page
    .getByRole('row', { name: /^Open INV-/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Return items' }).click();
  const dialog = page.getByRole('dialog', { name: /^Return items from/ });
  await dialog
    .getByRole('button', { name: /^Increase Quantity of/ })
    .first()
    .click();
  await dialog.getByRole('combobox', { name: 'Reason' }).click();
  await page.getByRole('option', { name: 'Faulty or damaged' }).click();
  await capture(page, 'returns', theme);
  await page.keyboard.press('Escape');

  // Reports.
  await page.goto('/reports');
  await expect(page.getByRole('table', { name: 'Sales by day' })).toBeVisible();
  await capture(page, 'reports', theme);

  // POS, as staff: a few popular items in the cart.
  const page1 = await (await api.get('/api/v1/products?limit=100&page=1')).json();
  const page2 = await (await api.get('/api/v1/products?limit=100&page=2')).json();
  const products = [...page1.data, ...page2.data];
  const pick = (name) => products.find((p) => p.name === name);
  await page.getByRole('button', { name: /account menu$/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await signIn(page, 'staff');
  for (const name of [
    'Clear MagSafe case, iPhone 16',
    'Tempered glass, iPhone 16',
    'USB-C to USB-C cable 1m',
    '20W USB-C fast charger',
  ]) {
    const product = pick(name);
    if (!product || product.stock < 1) continue;
    await page.keyboard.type(product.barcode);
    await page.keyboard.press('Enter');
  }
  await page.keyboard.press('+');
  await expect(page.getByRole('list', { name: 'Cart items' })).toBeVisible();
  await capture(page, 'pos', theme);
}
