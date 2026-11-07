import { Router } from 'express';
import { z } from 'zod';
import { customerSchema, customerUpdateSchema } from '@tillbook/shared/schemas';
import { listQuery } from '#src/lib/pagination.js';
import { idParam } from '#src/lib/params.js';
import { requireAuth, requireRole } from '#src/middleware/auth.js';
import { validate } from '#src/middleware/validate.js';
import { auditContext } from '#src/services/activity.service.js';
import * as customers from '#src/services/customers.service.js';

export const customersRouter = Router();

const query = listQuery(['name', 'createdAt', 'visits', 'totalSpent', 'lastPurchaseAt'], 'name', {
  status: z.enum(['active', 'deleted']).optional(),
});

// Staff look up, add and edit customers at the till. Deleting is for admins.
customersRouter.use(requireAuth);

customersRouter.get('/', validate({ query }), async (req, res) => {
  const q = req.valid.query;
  if (q.status === 'deleted' && req.user.role !== 'admin') q.status = undefined;
  res.json(await customers.listCustomers(q));
});

customersRouter.get('/:id', validate({ params: idParam }), async (req, res) => {
  res.json({ data: await customers.getCustomer(req.valid.params.id, req.user.role) });
});

customersRouter.post('/', validate({ body: customerSchema }), async (req, res) => {
  res.status(201).json({ data: await customers.createCustomer(req.valid.body, auditContext(req)) });
});

customersRouter.patch(
  '/:id',
  validate({ params: idParam, body: customerUpdateSchema }),
  async (req, res) => {
    const data = await customers.updateCustomer(
      req.valid.params.id,
      req.valid.body,
      auditContext(req),
    );
    res.json({ data });
  },
);

customersRouter.delete(
  '/:id',
  requireRole('admin'),
  validate({ params: idParam }),
  async (req, res) => {
    await customers.deleteCustomer(req.valid.params.id, auditContext(req));
    res.status(204).end();
  },
);

customersRouter.post(
  '/:id/restore',
  requireRole('admin'),
  validate({ params: idParam }),
  async (req, res) => {
    res.json({ data: await customers.restoreCustomer(req.valid.params.id, auditContext(req)) });
  },
);
