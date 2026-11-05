import { Router } from 'express';
import { changePasswordSchema, demoLoginSchema, loginSchema } from '@tillbook/shared/schemas';
import { REFRESH_COOKIE, clearAuthCookies, setAuthCookies } from '#src/lib/cookies.js';
import { requireAuth } from '#src/middleware/auth.js';
import { authLimiter } from '#src/middleware/rateLimit.js';
import { validate } from '#src/middleware/validate.js';
import { serializeUser } from '#src/serializers/user.js';
import * as auth from '#src/services/auth.service.js';

export const authRouter = Router();

const meta = (req) => ({ userAgent: req.get('user-agent') ?? '', ip: req.ip ?? '' });

function respondWithSession(res, { user, tokens }) {
  setAuthCookies(res, tokens);
  res.set('Cache-Control', 'no-store').json({ user: serializeUser(user) });
}

authRouter.post('/login', authLimiter, validate({ body: loginSchema }), async (req, res) => {
  respondWithSession(res, await auth.login(req.valid.body, meta(req)));
});

authRouter.post('/demo', authLimiter, validate({ body: demoLoginSchema }), async (req, res) => {
  respondWithSession(res, await auth.loginDemo(req.valid.body.role, meta(req)));
});

authRouter.post('/refresh', async (req, res) => {
  try {
    respondWithSession(res, await auth.refresh(req.cookies?.[REFRESH_COOKIE]));
  } catch (err) {
    clearAuthCookies(res);
    throw err;
  }
});

authRouter.post('/logout', async (req, res) => {
  await auth.logout(req.cookies?.[REFRESH_COOKIE]);
  clearAuthCookies(res);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store').json({ user: req.user });
});

authRouter.post(
  '/password',
  requireAuth,
  authLimiter,
  validate({ body: changePasswordSchema }),
  async (req, res) => {
    await auth.changePassword(req.user, req.valid.body, {
      sessionId: auth.sessionIdFromRefresh(req.cookies?.[REFRESH_COOKIE]),
      ip: req.ip,
    });
    res.status(204).end();
  },
);
