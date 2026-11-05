import { rateLimit } from 'express-rate-limit';
import { ERROR_CODES } from '@tillbook/shared/constants';
import { env } from '#src/config/env.js';

/** Sign-in endpoints: N attempts per IP per 15 minutes. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: env.AUTH_RATE_LIMIT,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: {
        code: ERROR_CODES.RATE_LIMITED,
        message: 'Too many sign-in attempts. Wait 15 minutes and try again.',
      },
    });
  },
});
