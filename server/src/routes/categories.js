import { Router } from 'express';
import { categorySchema } from '@tillbook/shared/schemas';
import { idParam } from '#src/lib/params.js';
import { requireAuth, requireRole } from '#src/middleware/auth.js';
import { validate } from '#src/middleware/validate.js';
import { auditContext } from '#src/services/activity.service.js';
import * as categories from '#src/services/categories.service.js';

export const categoriesRouter = Router();

categoriesRouter.use(requireAuth);

categoriesRouter.get('/', async (_req, res) => {
  res.json({ data: await categories.listCategories() });
});

categoriesRouter.post(
  '/',
  requireRole('admin'),
  validate({ body: categorySchema }),
  async (req, res) => {
    res
      .status(201)
      .json({ data: await categories.createCategory(req.valid.body, auditContext(req)) });
  },
);

categoriesRouter.patch(
  '/:id',
  requireRole('admin'),
  validate({ params: idParam, body: categorySchema }),
  async (req, res) => {
    const data = await categories.renameCategory(
      req.valid.params.id,
      req.valid.body,
      auditContext(req),
    );
    res.json({ data });
  },
);

categoriesRouter.delete(
  '/:id',
  requireRole('admin'),
  validate({ params: idParam }),
  async (req, res) => {
    await categories.deleteCategory(req.valid.params.id, auditContext(req));
    res.status(204).end();
  },
);
