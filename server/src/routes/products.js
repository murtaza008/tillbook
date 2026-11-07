import { Router } from 'express';
import { z } from 'zod';
import { objectIdField, productSchema, productUpdateSchema } from '@tillbook/shared/schemas';
import { listQuery } from '#src/lib/pagination.js';
import { idParam } from '#src/lib/params.js';
import { requireAuth, requireRole } from '#src/middleware/auth.js';
import { validate } from '#src/middleware/validate.js';
import { auditContext } from '#src/services/activity.service.js';
import * as products from '#src/services/products.service.js';
import { productSales } from '#src/services/sales.service.js';
import { productMovements } from '#src/services/stock.service.js';

export const productsRouter = Router();

const filters = {
  category: objectIdField.optional(),
  stock: z.enum(['in', 'low', 'out']).optional(),
  status: z.enum(['active', 'inactive', 'deleted']).optional(),
};
const STAFF_SORTS = ['name', 'sku', 'sellingPrice', 'stock', 'createdAt', 'updatedAt'];
// Sorting by cost would leak it through the order, so only admins may.
const ADMIN_SORTS = [...STAFF_SORTS, 'buyingPrice'];
const staffQuery = listQuery(STAFF_SORTS, 'name', filters);
const adminQuery = listQuery(ADMIN_SORTS, 'name', filters);

productsRouter.use(requireAuth);

productsRouter.get('/', async (req, res) => {
  const query = (req.user.role === 'admin' ? adminQuery : staffQuery).parse(req.query);
  if (query.status === 'deleted' && req.user.role !== 'admin') query.status = undefined;
  res.json(await products.listProducts(query, req.user.role));
});

productsRouter.get('/brands', async (_req, res) => {
  res.json({ data: await products.listBrands() });
});

productsRouter.get('/:id', validate({ params: idParam }), async (req, res) => {
  res.json({ data: await products.getProduct(req.valid.params.id, req.user.role) });
});

productsRouter.get('/:id/price-history', validate({ params: idParam }), async (req, res) => {
  res.json({ data: await products.getPriceHistory(req.valid.params.id, req.user.role) });
});

// Last 20 ledger rows for the product drawer; staff get them without unit cost.
productsRouter.get('/:id/movements', validate({ params: idParam }), async (req, res) => {
  res.json({ data: await productMovements(req.valid.params.id, req.user.role) });
});

// Last 20 sales of the product; staff get them without cost or profit.
productsRouter.get('/:id/sales', validate({ params: idParam }), async (req, res) => {
  res.json({ data: await productSales(req.valid.params.id, req.user.role) });
});

productsRouter.post(
  '/',
  requireRole('admin'),
  validate({ body: productSchema }),
  async (req, res) => {
    res.status(201).json({ data: await products.createProduct(req.valid.body, auditContext(req)) });
  },
);

productsRouter.patch(
  '/:id',
  requireRole('admin'),
  validate({ params: idParam, body: productUpdateSchema }),
  async (req, res) => {
    const data = await products.updateProduct(
      req.valid.params.id,
      req.valid.body,
      auditContext(req),
    );
    res.json({ data });
  },
);

productsRouter.delete(
  '/:id',
  requireRole('admin'),
  validate({ params: idParam }),
  async (req, res) => {
    await products.deleteProduct(req.valid.params.id, auditContext(req));
    res.status(204).end();
  },
);

productsRouter.post(
  '/:id/restore',
  requireRole('admin'),
  validate({ params: idParam }),
  async (req, res) => {
    res.json({ data: await products.restoreProduct(req.valid.params.id, auditContext(req)) });
  },
);
