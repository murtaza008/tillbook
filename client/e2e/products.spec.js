import { expect, test } from '@playwright/test';
import { signInAsDemo, signOut, trackConsoleErrors } from './helpers';

test.describe.configure({ mode: 'serial' });

test('admin manages a product end to end', async ({ page }) => {
  const errors = trackConsoleErrors(page);
  await signInAsDemo(page, 'admin');
  await page.goto('/products');

  // Category first.
  await page.getByRole('button', { name: 'Categories' }).click();
  const categories = page.getByRole('dialog', { name: 'Categories' });
  await categories.getByLabel('Category name').fill('Cables');
  await categories.getByRole('button', { name: 'Add' }).click();
  await expect(categories.getByText('0 products')).toBeVisible();
  await page.keyboard.press('Escape');

  // Product.
  await page.getByRole('button', { name: 'Add product' }).first().click();
  const form = page.getByRole('dialog', { name: 'Add product' });
  await form.getByRole('textbox', { name: 'Name' }).fill('USB-C to USB-C cable 1m');
  await form.getByRole('textbox', { name: 'SKU' }).fill('cbl-usbc-1m');
  await form.getByRole('textbox', { name: 'Barcode' }).fill('8901000000011');
  await form.getByRole('combobox', { name: 'Category' }).click();
  await page.getByRole('option', { name: 'Cables', exact: true }).click();
  await form.getByRole('textbox', { name: 'Selling price' }).fill('8.99');
  await form.getByRole('textbox', { name: 'Buying price' }).fill('3.5');
  await expect(form.getByText(/Margin\s+61\.1%/)).toBeVisible();
  await form.getByRole('button', { name: 'Add product' }).click();
  await expect(form).toBeHidden();

  const row = page.getByRole('row', { name: /USB-C to USB-C cable 1m/ });
  await expect(row).toContainText('CBL-USBC-1M');
  await expect(row).toContainText('$8.99');
  await expect(row).toContainText('$3.50');
  await expect(row).toContainText('Out');

  // Drawer via row click, then edit the price from it.
  await row.click();
  const drawer = page.getByRole('dialog', { name: 'USB-C to USB-C cable 1m' });
  await expect(drawer).toBeVisible();
  await expect(page).toHaveURL(/product=/);
  await drawer.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: /^Edit USB-C/ });
  await edit.getByRole('textbox', { name: 'Selling price' }).fill('9.49');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await drawer.getByRole('tab', { name: 'Price history' }).click();
  await expect(drawer.getByText('Edited by Amira Khan')).toBeVisible();
  await expect(drawer.getByText('Added by Amira Khan')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).not.toHaveURL(/product=/);

  // Delete and undo.
  await row.getByRole('button', { name: /Actions for/ }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete product' }).click();
  await expect(row).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('row', { name: /USB-C to USB-C cable 1m/ })).toBeVisible();

  expect(errors).toEqual([]);
});

test('staff see prices and stock but never cost', async ({ page }) => {
  await signInAsDemo(page, 'staff');
  await page.goto('/products');
  const row = page.getByRole('row', { name: /USB-C to USB-C cable 1m/ });
  await expect(row).toContainText('$9.49');
  await expect(page.getByRole('columnheader', { name: /Cost/ })).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: /Margin/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add product' })).toHaveCount(0);

  await row.click();
  const drawer = page.getByRole('dialog', { name: 'USB-C to USB-C cable 1m' });
  await expect(drawer.getByText('Price', { exact: true })).toBeVisible();
  await expect(drawer.getByText('Cost', { exact: true })).toHaveCount(0);
  await expect(drawer.getByText('$3.50')).toHaveCount(0);
  await expect(drawer.getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await signOut(page);
});

test('command palette finds a product by barcode', async ({ page }) => {
  await signInAsDemo(page, 'admin');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
  await page.keyboard.type('8901000000011');
  await page.getByRole('option', { name: /USB-C to USB-C cable 1m/ }).click();
  await expect(page.getByRole('dialog', { name: 'USB-C to USB-C cable 1m' })).toBeVisible();
});
