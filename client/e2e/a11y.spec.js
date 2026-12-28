import AxeBuilder from '@axe-core/playwright';
import { expect, request, test } from '@playwright/test';
import { signInAsDemo } from './helpers';

test.describe.configure({ mode: 'serial' });

let ids = {};

/** A product, a customer and a sale, so pages show real content, not only empty states. */
test.beforeAll(async ({ baseURL }) => {
  const api = await request.newContext({ baseURL });
  await api.post('/api/v1/auth/demo', { data: { role: 'admin' } });
  const category = await api.post('/api/v1/categories', { data: { name: 'A11y test' } });
  const product = await api.post('/api/v1/products', {
    data: {
      name: 'A11y test cable',
      sku: 'A11Y-CBL-1',
      barcode: '5000000000017',
      brand: 'Voltra',
      category: (await category.json()).data.id,
      buyingPrice: 300,
      sellingPrice: 899,
      reorderLevel: 2,
    },
  });
  const productId = (await product.json()).data.id;
  await api.post('/api/v1/stock/receipts', {
    data: {
      supplier: 'A11y supplier',
      lines: [{ product: productId, quantity: 10, unitCost: 300 }],
    },
  });
  const customer = await api.post('/api/v1/customers', {
    data: { name: 'A11y Customer', phone: '(555) 010-9999' },
  });
  const customerId = (await customer.json()).data.id;
  const sale = await api.post('/api/v1/sales', {
    data: {
      lines: [{ product: productId, quantity: 2 }],
      paymentMethod: 'card',
      customer: customerId,
    },
  });
  ids = { product: productId, customer: customerId, sale: (await sale.json()).data.id };
  await api.dispose();
});

/** Entrance animations are over: half-faded text would fail the contrast check. */
const animationsDone = (page) =>
  page
    .waitForFunction(
      () =>
        !document
          .getAnimations()
          .some(
            (a) => a.playState === 'running' && a.effect.getComputedTiming().endTime !== Infinity,
          ),
      null,
      { timeout: 5_000 },
    )
    .catch(() => {}); // still moving after 5 s: scan it as it is

/** Fail with a readable list: rule, impact, and the elements that break it. */
async function expectAccessible(page, name) {
  await animationsDone(page);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const problems = results.violations.map(
    (v) =>
      `${name}: [${v.impact}] ${v.id}: ${v.help}\n    ${v.nodes
        .slice(0, 5)
        .map((n) => n.target.join(' '))
        .join('\n    ')}`,
  );
  expect(problems, problems.join('\n')).toEqual([]);
}

const settle = (page) => page.waitForLoadState('networkidle');

// The scans judge pages at rest, so motion is reduced.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

// Every check runs in both themes: each colour token has a light and a dark value.
for (const theme of ['light', 'dark']) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('tillbook:theme', t), theme);
    });

    test('public pages are accessible', async ({ page }) => {
      await page.goto('/');
      await settle(page);
      await expectAccessible(page, 'landing');
      await page.goto('/login');
      await settle(page);
      await expectAccessible(page, 'login');
    });

    test('admin pages are accessible', async ({ page }) => {
      test.setTimeout(180_000);
      await signInAsDemo(page, 'admin');
      const pages = [
        ['/dashboard', 'dashboard'],
        ['/sales', 'sales'],
        [`/sales/${ids.sale}`, 'sale detail'],
        ['/returns', 'returns'],
        ['/products', 'products'],
        [`/products?product=${ids.product}`, 'product drawer'],
        ['/products/import', 'import'],
        ['/stock', 'stock movements'],
        ['/stock/receipts', 'stock receipts'],
        ['/stock/low', 'low stock'],
        ['/customers', 'customers'],
        [`/customers/${ids.customer}`, 'customer detail'],
        ['/reports', 'reports'],
        ['/reports?view=products', 'product report'],
        ['/activity', 'activity'],
        ['/settings', 'shop settings'],
        ['/settings/users', 'users'],
      ];
      for (const [path, name] of pages) {
        await page.goto(path);
        await settle(page);
        await expectAccessible(page, name);
      }
    });

    test('the till and its dialogs are accessible', async ({ page }) => {
      test.setTimeout(120_000);
      await signInAsDemo(page, 'staff');
      await settle(page);
      await expectAccessible(page, 'pos');

      await page.keyboard.type('5000000000017');
      await page.keyboard.press('Enter');
      await page.keyboard.press('F4');
      await expect(page.getByRole('dialog', { name: 'Discount on this sale' })).toBeVisible();
      await expectAccessible(page, 'discount dialog');
      await page.keyboard.press('Escape');

      await page.keyboard.press('F9');
      await expect(page.getByRole('dialog', { name: 'Take payment' })).toBeVisible();
      await expectAccessible(page, 'checkout dialog');
      await page.getByRole('radio', { name: 'Card' }).click();
      await page.getByRole('button', { name: 'Complete sale' }).click();
      await expect(page.getByRole('heading', { name: 'Sale complete' })).toBeVisible();
      await expectAccessible(page, 'sale complete');

      await page.goto(`/sales/${ids.sale}`);
      await page.getByRole('button', { name: 'Return items' }).click();
      await expect(page.getByRole('dialog', { name: /^Return items from/ })).toBeVisible();
      await expectAccessible(page, 'return dialog');

      await page.goto(`/print/receipt/${ids.sale}`);
      await settle(page);
      await expectAccessible(page, 'receipt');
    });
  });
}
