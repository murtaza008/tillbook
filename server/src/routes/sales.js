import { Router } from 'express';
import { z } from 'zod';
import { saleCreateSchema } from '@tillbook/shared/schemas';
import { idParam } from '#src/lib/params.js';
import { requireAuth } from '#src/middleware/auth.js';
import { validate } from '#src/middleware/validate.js';
import { auditContext } from '#src/services/activity.service.js';
import { invoicePdf } from '#src/services/invoice.service.js';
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

// A4 PDF invoice. ?tz= is the reader's time zone, so the date reads as they expect.
salesRouter.get(
  '/:id/invoice.pdf',
  validate({ params: idParam, query: z.object({ tz: z.string().max(64).optional() }) }),
  async (req, res) => {
    const { filename, buffer } = await invoicePdf(req.valid.params.id, {
      timeZone: req.valid.query.tz,
    });
    res
      .set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': buffer.length,
        'Cache-Control': 'private, no-store',
      })
      .send(buffer);
  },
);
