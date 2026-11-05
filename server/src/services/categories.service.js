import { conflict, notFound } from '#src/lib/errors.js';
import { Category } from '#src/models/Category.js';
import { Product } from '#src/models/Product.js';
import { serializeCategory } from '#src/serializers/product.js';
import { logActivity } from './activity.service.js';

const nameTaken = () =>
  conflict('A category with this name already exists.', { name: 'Already exists' });

export async function listCategories() {
  const [categories, counts] = await Promise.all([
    Category.find().sort({ nameKey: 1 }).lean(),
    Product.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.count]));
  return categories.map((c) =>
    serializeCategory(c, { productCount: byId.get(String(c._id)) ?? 0 }),
  );
}

export async function createCategory({ name }, audit) {
  if (await Category.exists({ nameKey: name.toLowerCase() })) throw nameTaken();
  const category = await Category.create({ name });
  await logActivity({
    ...audit,
    action: 'create',
    entity: 'category',
    entityId: category._id,
    label: category.name,
    after: { name: category.name },
  });
  return serializeCategory(category, { productCount: 0 });
}

export async function renameCategory(id, { name }, audit) {
  const category = await Category.findById(id);
  if (!category) throw notFound('Category not found.');
  const clash = await Category.exists({ nameKey: name.toLowerCase(), _id: { $ne: id } });
  if (clash) throw nameTaken();

  const before = { name: category.name };
  category.name = name;
  await category.save();
  await logActivity({
    ...audit,
    action: 'update',
    entity: 'category',
    entityId: category._id,
    label: category.name,
    before,
    after: { name: category.name },
  });
  const productCount = await Product.countDocuments({ category: id, deletedAt: null });
  return serializeCategory(category, { productCount });
}

export async function deleteCategory(id, audit) {
  const category = await Category.findById(id);
  if (!category) throw notFound('Category not found.');
  const inUse = await Product.countDocuments({ category: id, deletedAt: null });
  if (inUse > 0) {
    throw conflict(
      `“${category.name}” has ${inUse} product${inUse === 1 ? '' : 's'}. Move them to another category first.`,
    );
  }
  await category.deleteOne();
  await logActivity({
    ...audit,
    action: 'delete',
    entity: 'category',
    entityId: category._id,
    label: category.name,
    before: { name: category.name },
  });
}
