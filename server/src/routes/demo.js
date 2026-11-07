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

/**
 * POST /demo/reset with header X-Demo-Reset-Key: put the public demo back to a fresh shop
 * whose history ends today. Only exists when DEMO_MODE is on and DEMO_RESET_KEY is set;
 * otherwise it answers 404 like any unknown route.
 */
demoRouter.post(
  '/reset',
  rateLimit({ windowMs: 60_000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false }),
  async (req, res) => {
    if (!env.DEMO_MODE || !env.DEMO_RESET_KEY) throw notFound(`No route for POST ${req.path}`);
    if (!sameSecret(req.get('x-demo-reset-key') ?? '', env.DEMO_RESET_KEY)) {
      throw forbidden('Wrong reset key.');
    }
    const result = await resetDemo();
    req.log?.info({ result }, 'Demo data reset');
    res.json({ data: result });
  },
);
