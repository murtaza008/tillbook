import { forbidden, unauthenticated } from '#src/lib/errors.js';
import { ACCESS_COOKIE } from '#src/lib/cookies.js';
import { verifyAccessToken } from '#src/lib/tokens.js';
import { User } from '#src/models/User.js';

/**
 * Resolve the user from the access-token cookie. The user is re-read on every request so
 * deactivation and role changes apply immediately, not after the token expires.
 * `verify` lets the realtime handshake check its own ticket type the same way.
 */
export async function authenticate(token, verify = verifyAccessToken) {
  if (!token) return null;
  let payload;
  try {
    payload = verify(token);
  } catch {
    return null;
  }
  const user = await User.findById(payload.sub).select('name email role active isDemo').lean();
  if (!user || !user.active) return null;
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    isDemo: Boolean(user.isDemo),
  };
}

export async function requireAuth(req, _res, next) {
  const user = await authenticate(req.cookies?.[ACCESS_COOKIE]);
  if (!user) throw unauthenticated();
  req.user = user;
  next();
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) throw unauthenticated();
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
}

export const isAdmin = (req) => req.user?.role === 'admin';
