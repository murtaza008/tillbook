import { Router } from 'express';
import { customerSchema } from '@tillbook/shared/schemas';
import { listQuery } from '#src/lib/pagination.js';
import { requireAuth } from '#src/middleware/auth.js';
import { validate } from '#src/middleware/validate.js';
import { auditContext } from '#src/services/activity.service.js';
import * as customers from '#src/services/customers.service.js';

export const customersRouter = Router();

const query = listQuery(['name', 'createdAt'], 'name');

// Staff look up and add customers at the till.
customersRouter.use(requireAuth);

customersRouter.get('/', validate({ query }), async (req, res) => {
  res.json(await customers.listCustomers(req.valid.query));
});

customersRouter.post('/', validate({ body: customerSchema }), async (req, res) => {
  res.status(201).json({ data: await customers.createCustomer(req.valid.body, auditContext(req)) });
});
