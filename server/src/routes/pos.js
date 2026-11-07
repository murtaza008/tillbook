import { Router } from 'express';
import { settingsUpdateSchema } from '@tillbook/shared/schemas';
import { requireAuth, requireRole } from '#src/middleware/auth.js';
import { validate } from '#src/middleware/validate.js';
import { auditContext } from '#src/services/activity.service.js';
import { posCatalog } from '#src/services/pos.service.js';
import { getSettings, serializeSettings, updateSettings } from '#src/services/settings.service.js';

export const posRouter = Router();
export const settingsRouter = Router();

posRouter.use(requireAuth);

// Revalidated on every fetch; the ETag turns an unchanged catalogue into a 304.
posRouter.get('/catalog', async (_req, res) => {
  res.set('Cache-Control', 'private, no-cache').json({ data: await posCatalog() });
});

settingsRouter.use(requireAuth);

settingsRouter.get('/', async (_req, res) => {
  res.json({ data: serializeSettings(await getSettings()) });
});

settingsRouter.patch(
  '/',
  requireRole('admin'),
  validate({ body: settingsUpdateSchema }),
  async (req, res) => {
    res.json({ data: await updateSettings(req.valid.body, auditContext(req)) });
  },
);
