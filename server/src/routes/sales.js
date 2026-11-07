import { Router } from 'express';
import { saleCreateSchema } from '@tillbook/shared/schemas';
import { idParam } from '#src/lib/params.js';
import { requireAuth } from '#src/middleware/auth.js';
import { validate } from '#src/middleware/validate.js';
import { auditContext } from '#src/services/activity.service.js';
import * as sales from '#src/services/sales.service.js';

export const salesRouter = Router();

// Admins and staff both sell. Staff responses leave out cost and profit.
salesRouter.use(requireAuth);

salesRouter.post('/', validate({ body: saleCreateSchema }), async (req, res) => {
  const { sale, replayed } = await sales.createSale(req.valid.body, auditContext(req));
  res.status(replayed ? 200 : 201).json({ data: sale, replayed });
});

salesRouter.get('/:id', validate({ params: idParam }), async (req, res) => {
  res.json({ data: await sales.getSale(req.valid.params.id, req.user.role) });
});
