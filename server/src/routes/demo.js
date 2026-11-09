import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '#src/config/env.js';
import { forbidden, notFound } from '#src/lib/errors.js';
import { resetDemo } from '#src/services/demo.service.js';

export const demoRouter = Router();

const sameSecret = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

const limiter = () =>
  rateLimit({ windowMs: 60_000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false });

/**
 * Put the public demo back to a fresh shop whose history ends today. Only exists when
 * DEMO_MODE is on and a reset key is set; otherwise it answers 404 like any unknown route.
 */
function resetWith(readKey) {
  return async (req, res) => {
    const key = env.DEMO_RESET_KEY ?? env.CRON_SECRET;
    if (!env.DEMO_MODE || !key) throw notFound(`No route for ${req.method} ${req.path}`);
    if (!sameSecret(readKey(req) ?? '', key)) throw forbidden('Wrong reset key.');
    const result = await resetDemo();
    req.log?.info({ result }, 'Demo data reset');
    res.set('Cache-Control', 'no-store').json({ data: result });
  };
}

// Any scheduler or script that has the key (e.g. on a host without Vercel Cron).
demoRouter.post(
  '/reset',
  limiter(),
  resetWith((req) => req.get('x-demo-reset-key')),
);

// Vercel Cron: GET with "Authorization: Bearer <CRON_SECRET>".
demoRouter.get(
  '/reset',
  limiter(),
  resetWith((req) => req.get('authorization')?.replace(/^Bearer /, '')),
);
