import { Router } from 'express';
import { z } from 'zod';
import { PAYMENT_METHOD_VALUES, RETURN_REASON_VALUES } from '@tillbook/shared/constants';
import { objectIdField } from '@tillbook/shared/schemas';
import { listQuery } from '#src/lib/pagination.js';
import { idParam, instant } from '#src/lib/params.js';
import { requireAuth } from '#src/middleware/auth.js';
import { validate } from '#src/middleware/validate.js';
import * as returns from '#src/services/returns.service.js';

export const returnsRouter = Router();

const query = listQuery(['createdAt', 'totalRefund'], '-createdAt', {
  from: instant.optional(),
  to: instant.optional(),
  refundMethod: z.enum(PAYMENT_METHOD_VALUES).optional(),
  reason: z.enum(RETURN_REASON_VALUES).optional(),
  user: objectIdField.optional(),
});

returnsRouter.use(requireAuth);

returnsRouter.get('/', validate({ query }), async (req, res) => {
  res.json(await returns.listReturns(req.valid.query, req.user.role));
});

returnsRouter.get('/:id', validate({ params: idParam }), async (req, res) => {
  res.json({ data: await returns.getReturn(req.valid.params.id, req.user.role) });
});
