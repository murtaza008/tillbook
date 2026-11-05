import { marginPercent } from '@tillbook/shared/money';
import { stockStatus } from '@tillbook/shared/schemas';
import { canSeeCost } from './visibility.js';

const id = (value) => (value ? String(value._id ?? value) : null);

export function serializeCategory(category, extra = {}) {
  if (!category) return null;
  return { id: id(category), name: category.name, ...extra };
}

/**
 * The only shape a product leaves the API in. Staff never get buying price or margin;
 * the fields are left out entirely, not nulled.
 */
export function serializeProduct(product, role) {
  if (!product) return null;
  const category =
    product.category && typeof product.category === 'object' && 'name' in product.category
      ? serializeCategory(product.category)
      : { id: id(product.category), name: null };

  const out = {
    id: id(product),
    name: product.name,
    sku: product.sku,
    barcode: product.barcode ?? null,
    category,
    brand: product.brand ?? '',
    sellingPrice: product.sellingPrice,
    stock: product.stock ?? 0,
    reorderLevel: product.reorderLevel ?? 0,
    stockStatus: stockStatus(product.stock ?? 0, product.reorderLevel ?? 0),
    active: product.active,
    imageUrl: product.imageUrl ?? '',
    deletedAt: product.deletedAt ?? null,
    createdAt: product.createdAt ?? null,
    updatedAt: product.updatedAt ?? null,
  };

  if (canSeeCost(role)) {
    out.buyingPrice = product.buyingPrice;
    out.marginPercent = marginPercent(product.sellingPrice, product.buyingPrice);
  }
  return out;
}

export function serializePriceChange(change, role) {
  const out = {
    id: id(change),
    sellingPrice: change.sellingPrice,
    previousSellingPrice: change.previousSellingPrice,
    source: change.source,
    userName: change.userName,
    createdAt: change.createdAt,
  };
  if (canSeeCost(role)) {
    out.buyingPrice = change.buyingPrice;
    out.previousBuyingPrice = change.previousBuyingPrice;
  }
  return out;
}
