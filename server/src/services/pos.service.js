import { Category } from '#src/models/Category.js';
import { Product } from '#src/models/Product.js';

/**
 * Everything the till needs to search and scan without a round trip per keystroke: every
 * sellable product in a compact shape (no cost, whatever the role) plus the categories.
 * A few hundred products is a few kilobytes gzipped, and search then runs in memory.
 */
export async function posCatalog() {
  const [products, categories] = await Promise.all([
    Product.find({ deletedAt: null, active: true })
      .select('name sku barcode category brand sellingPrice stock reorderLevel')
      .sort({ name: 1 })
      .lean(),
    Category.find().select('name').sort({ nameKey: 1 }).lean(),
  ]);

  return {
    products: products.map((p) => ({
      id: String(p._id),
      name: p.name,
      sku: p.sku,
      barcode: p.barcode ?? null,
      category: String(p.category),
      brand: p.brand ?? '',
      sellingPrice: p.sellingPrice,
      stock: p.stock,
      reorderLevel: p.reorderLevel,
    })),
    categories: categories.map((c) => ({ id: String(c._id), name: c.name })),
  };
}
