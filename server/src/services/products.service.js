import mongoose from 'mongoose';
import { withTransaction } from '#src/lib/db.js';
import { badRequest, conflict, notFound } from '#src/lib/errors.js';
import { escapeRegex, paginate } from '#src/lib/pagination.js';
import { Category } from '#src/models/Category.js';
import { PriceChange } from '#src/models/PriceChange.js';
import { Product } from '#src/models/Product.js';
import { serializePriceChange, serializeProduct } from '#src/serializers/product.js';
import { diffChanges, logActivity } from './activity.service.js';
import { getSettings } from './settings.service.js';

// Fields an admin can edit. Stock is not here: it only changes through the stock ledger.
const EDITABLE = [
  'name',
  'sku',
  'barcode',
  'category',
  'brand',
  'buyingPrice',
  'sellingPrice',
  'reorderLevel',
  'active',
  'imageUrl',
];
const snapshot = (doc) =>
  Object.fromEntries(
    EDITABLE.map((key) => [key, key === 'category' ? String(doc[key]) : doc[key]]),
  );

export function productFilter({ q, category, stock, status }) {
  const filter = status === 'deleted' ? { deletedAt: { $ne: null } } : { deletedAt: null };
  if (status === 'active') filter.active = true;
  if (status === 'inactive') filter.active = false;
  if (category) filter.category = new mongoose.Types.ObjectId(category);

  if (stock === 'out') filter.stock = { $lte: 0 };
  if (stock === 'low')
    filter.$expr = { $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', '$reorderLevel'] }] };
  if (stock === 'in') filter.$expr = { $gt: ['$stock', '$reorderLevel'] };

  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: pattern }, { sku: pattern }, { barcode: pattern }, { brand: pattern }];
  }
  return filter;
}

export async function listProducts(query, role) {
  return paginate(Product, productFilter(query), query, {
    populate: { path: 'category', select: 'name' },
    map: (p) => serializeProduct(p, role),
  });
}

async function findProduct(id) {
  const product = await Product.findById(id).populate('category', 'name');
  if (!product) throw notFound('Product not found.');
  return product;
}

export async function getProduct(id, role) {
  return serializeProduct((await findProduct(id)).toObject(), role);
}

async function assertUnique({ sku, barcode }, exceptId) {
  const not = exceptId ? { _id: { $ne: exceptId } } : {};
  if (sku) {
    const clash = await Product.findOne({ sku, ...not })
      .select('name deletedAt')
      .lean();
    if (clash) {
      throw conflict(
        clash.deletedAt
          ? `SKU ${sku} belongs to the deleted product “${clash.name}”. Restore that product instead.`
          : `SKU ${sku} is already used by “${clash.name}”.`,
        { sku: 'Already in use' },
      );
    }
  }
  if (barcode) {
    const clash = await Product.findOne({ barcode, ...not })
      .select('name')
      .lean();
    if (clash) {
      throw conflict(`Barcode ${barcode} is already used by “${clash.name}”.`, {
        barcode: 'Already in use',
      });
    }
  }
}

async function assertCategory(id) {
  if (id && !(await Category.exists({ _id: id }))) {
    throw badRequest('Choose a category that exists.', { category: 'Category not found' });
  }
}

export async function createProduct(input, audit) {
  await Promise.all([assertUnique(input), assertCategory(input.category)]);

  // No reorder level given → the shop default from Settings.
  const reorderLevel = input.reorderLevel ?? (await getSettings()).defaultReorderLevel;
  const product = await withTransaction(async (session) => {
    const [created] = await Product.create([{ ...input, reorderLevel, stock: 0 }], { session });
    await PriceChange.create(
      [
        {
          product: created._id,
          buyingPrice: created.buyingPrice,
          sellingPrice: created.sellingPrice,
          source: 'created',
          user: audit.actor.id,
          userName: audit.actor.name,
        },
      ],
      { session },
    );
    await logActivity({
      ...audit,
      session,
      action: 'create',
      entity: 'product',
      entityId: created._id,
      label: created.name,
      after: snapshot(created),
    });
    return created;
  });

  return getProduct(product._id, 'admin');
}

export async function updateProduct(id, input, audit) {
  const product = await Product.findById(id);
  if (!product) throw notFound('Product not found.');
  if (product.deletedAt) throw conflict('This product is deleted. Restore it before editing.');

  await Promise.all([
    assertUnique(
      {
        sku: input.sku && input.sku !== product.sku ? input.sku : null,
        barcode: input.barcode && input.barcode !== product.barcode ? input.barcode : null,
      },
      product._id,
    ),
    assertCategory(input.category),
  ]);

  const before = snapshot(product);
  for (const key of EDITABLE) {
    if (input[key] !== undefined) product[key] = input[key];
  }
  const after = snapshot(product);
  const changes = diffChanges(before, after);
  const priceChanged =
    before.buyingPrice !== after.buyingPrice || before.sellingPrice !== after.sellingPrice;

  await withTransaction(async (session) => {
    await product.save({ session });
    if (priceChanged) {
      await PriceChange.create(
        [
          {
            product: product._id,
            buyingPrice: after.buyingPrice,
            sellingPrice: after.sellingPrice,
            previousBuyingPrice: before.buyingPrice,
            previousSellingPrice: before.sellingPrice,
            source: 'manual',
            user: audit.actor.id,
            userName: audit.actor.name,
          },
        ],
        { session },
      );
    }
    await logActivity({
      ...audit,
      session,
      action: 'update',
      entity: 'product',
      entityId: product._id,
      label: product.name,
      changes,
    });
  });

  return getProduct(product._id, 'admin');
}

/** Soft delete: hidden from the catalogue and POS; past sales and reports keep it. */
export async function deleteProduct(id, audit) {
  const product = await Product.findById(id);
  if (!product || product.deletedAt) throw notFound('Product not found.');
  product.deletedAt = new Date();
  await withTransaction(async (session) => {
    await product.save({ session });
    await logActivity({
      ...audit,
      session,
      action: 'delete',
      entity: 'product',
      entityId: product._id,
      label: product.name,
      changes: {
        before: { deletedAt: null },
        after: { deletedAt: product.deletedAt.toISOString() },
      },
    });
  });
}

export async function restoreProduct(id, audit) {
  const product = await Product.findById(id);
  if (!product) throw notFound('Product not found.');
  if (!product.deletedAt) return getProduct(id, 'admin');
  const deletedAt = product.deletedAt.toISOString();
  product.deletedAt = null;
  await withTransaction(async (session) => {
    await product.save({ session });
    await logActivity({
      ...audit,
      session,
      action: 'restore',
      entity: 'product',
      entityId: product._id,
      label: product.name,
      changes: { before: { deletedAt }, after: { deletedAt: null } },
    });
  });
  return getProduct(id, 'admin');
}

export async function getPriceHistory(id, role, limit = 20) {
  if (!(await Product.exists({ _id: id }))) throw notFound('Product not found.');
  const rows = await PriceChange.find({ product: id })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .lean();
  return rows.map((row) => serializePriceChange(row, role));
}

export async function listBrands() {
  const brands = await Product.distinct('brand', { deletedAt: null, brand: { $ne: '' } });
  return brands.sort((a, b) => a.localeCompare(b));
}
