import { Router } from 'express';
import { requireAuth } from '#src/middleware/auth.js';
import { posCatalog } from '#src/services/pos.service.js';
import { getSettings, serializeSettings } from '#src/services/settings.service.js';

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
