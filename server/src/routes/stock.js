import { Router } from 'express';
import { z } from 'zod';
import { STOCK_MOVEMENT_TYPE_VALUES } from '@tillbook/shared/constants';
import { adjustmentSchema, objectIdField, stockInSchema } from '@tillbook/shared/schemas';
import { listQuery } from '#src/lib/pagination.js';
import { idParam } from '#src/lib/params.js';
import { requireAuth, requireRole } from '#src/middleware/auth.js';
import { validate } from '#src/middleware/validate.js';
import { auditContext } from '#src/services/activity.service.js';
import { reconcileStock } from '#src/services/ledger.service.js';
import * as stock from '#src/services/stock.service.js';

export const stockRouter = Router();

// "2026-11-06" → start of that day; `to` covers the whole day.
const dayStart = z.iso.date().transform((d) => new Date(`${d}T00:00:00.000Z`));
const dayEnd = z.iso.date().transform((d) => new Date(`${d}T23:59:59.999Z`));

const movementsQuery = listQuery(['createdAt', 'quantity'], '-createdAt', {
  product: objectIdField.optional(),
  type: z.enum(STOCK_MOVEMENT_TYPE_VALUES).optional(),
  user: objectIdField.optional(),
  from: dayStart.optional(),
  to: dayEnd.optional(),
});
const receiptsQuery = listQuery(['createdAt', 'totalCost', 'supplier'], '-createdAt');

stockRouter.use(requireAuth, requireRole('admin'));

stockRouter.get('/summary', async (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ data: await stock.stockSummary() });
});

stockRouter.get(
  '/low',
  validate({ query: z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }) }),
  async (req, res) => {
    res.json({ data: await stock.lowStock(req.valid.query, req.user.role) });
  },
);

stockRouter.get('/movements', validate({ query: movementsQuery }), async (req, res) => {
  res.json(await stock.listMovements(req.valid.query, req.user.role));
});

stockRouter.get('/receipts', validate({ query: receiptsQuery }), async (req, res) => {
  res.json(await stock.listStockIns(req.valid.query));
});

stockRouter.get('/receipts/:id', validate({ params: idParam }), async (req, res) => {
  res.json({ data: await stock.getStockIn(req.valid.params.id) });
});

stockRouter.post('/receipts', validate({ body: stockInSchema }), async (req, res) => {
  res.status(201).json({ data: await stock.createStockIn(req.valid.body, auditContext(req)) });
});

stockRouter.post('/adjustments', validate({ body: adjustmentSchema }), async (req, res) => {
  res.status(201).json({ data: await stock.createAdjustment(req.valid.body, auditContext(req)) });
});

// Read-only check that cached stock matches the ledger. Fixing is done with the CLI script.
stockRouter.get('/reconcile', async (_req, res) => {
  res.json({ data: await reconcileStock({ fix: false }) });
});
