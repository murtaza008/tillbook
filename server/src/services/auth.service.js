import { env } from '#src/config/env.js';
import { forbidden, notFound, unauthenticated } from '#src/lib/errors.js';
import { logger } from '#src/lib/logger.js';
import { hashPassword, verifyPassword } from '#src/lib/password.js';
import {
  REFRESH_TTL_MS,
  hashToken,
  newJti,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '#src/lib/tokens.js';
import { Session } from '#src/models/Session.js';
import { User } from '#src/models/User.js';
import { logActivity } from './activity.service.js';

// Two tabs can refresh at the same instant with the same cookie. The slower one presents
// the token that was just rotated; accept it for a few seconds instead of treating it as theft.
const ROTATION_GRACE_MS = 20_000;

const sessionExpired = () => unauthenticated('Your session has ended. Sign in again.');

async function issueTokens(user, session) {
  const jti = newJti();
  session.previousJtiHash = session.jtiHash ?? null;
  session.jtiHash = hashToken(jti);
  session.rotatedAt = new Date();
  await session.save();
  return {
    accessToken: signAccessToken(user),
    refreshToken: signRefreshToken({ userId: user._id, sessionId: session._id, jti }),
    remember: session.remember,
  };
}

async function startSession(user, { remember = true, userAgent = '', ip = '' } = {}) {
  // Not saved yet: issueTokens sets the first jti and saves.
  const session = new Session({
    user: user._id,
    remember,
    userAgent: userAgent.slice(0, 300),
    ip,
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  });
  const tokens = await issueTokens(user, session);
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
  return { user, tokens };
}

export async function login({ email, password, remember }, meta) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const ok = await verifyPassword(password, user?.passwordHash);
  if (!user || !ok) throw unauthenticated('Email or password is incorrect.');
  if (!user.active) {
    throw unauthenticated('This account is deactivated. Ask an admin to reactivate it.');
  }
  return startSession(user, { ...meta, remember });
}

export async function loginDemo(role, meta) {
  if (!env.DEMO_MODE) throw notFound('Demo sign-in is not enabled on this server.');
  const user = await User.findOne({ isDemo: true, role, active: true });
  if (!user) throw notFound('The demo account is not set up yet. Try again in a minute.');
  return startSession(user, { ...meta, remember: true });
}

export async function revokeSession(sessionId, reason) {
  await Session.updateOne(
    { _id: sessionId, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: reason } },
  );
}

export async function revokeUserSessions(userId, reason, { except } = {}) {
  const filter = { user: userId, revokedAt: null };
  if (except) filter._id = { $ne: except };
  await Session.updateMany(filter, { $set: { revokedAt: new Date(), revokedReason: reason } });
}

function readRefreshToken(token) {
  if (!token) return null;
  try {
    return verifyRefreshToken(token);
  } catch {
    return null;
  }
}

export async function refresh(token) {
  const payload = readRefreshToken(token);
  if (!payload) throw sessionExpired();

  const session = await Session.findById(payload.sid);
  if (!session || session.revokedAt || String(session.user) !== payload.sub) {
    throw sessionExpired();
  }

  const presented = hashToken(payload.jti);
  const isCurrent = presented === session.jtiHash;
  const isRecentPrevious =
    presented === session.previousJtiHash &&
    Date.now() - (session.rotatedAt?.getTime() ?? 0) < ROTATION_GRACE_MS;

  if (!isCurrent && !isRecentPrevious) {
    // An old refresh token was replayed: assume it leaked and end the session.
    await revokeSession(session._id, 'reuse_detected');
    logger.warn({ sessionId: String(session._id) }, 'Refresh token reuse detected');
    throw sessionExpired();
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.active) {
    await revokeSession(session._id, 'user_inactive');
    throw sessionExpired();
  }

  return { user, tokens: await issueTokens(user, session) };
}

export async function logout(token) {
  const payload = readRefreshToken(token);
  if (payload?.sid) await revokeSession(payload.sid, 'logout');
}

export function sessionIdFromRefresh(token) {
  return readRefreshToken(token)?.sid ?? null;
}

export async function changePassword(actor, { currentPassword, newPassword }, { sessionId, ip }) {
  const user = await User.findById(actor.id).select('+passwordHash');
  if (!user) throw unauthenticated();
  if (user.isDemo) {
    throw forbidden('Demo accounts can’t change their password. Everyone shares them.');
  }
  const ok = await verifyPassword(currentPassword, user.passwordHash);
  if (!ok) {
    throw unauthenticated('Current password is incorrect.');
  }

  user.passwordHash = await hashPassword(newPassword);
  await user.save();
  // Sign out every other device; keep this one.
  await revokeUserSessions(user._id, 'password_changed', { except: sessionId });
  await logActivity({
    actor,
    ip,
    action: 'update',
    entity: 'user',
    entityId: user._id,
    label: user.name,
    changes: { before: { password: '••••••' }, after: { password: 'changed' } },
  });
}

const DEMO_ACCOUNTS = [
  { name: 'Amira Khan', email: 'admin@demo.tillbook.app', role: 'admin' },
  { name: 'Daniel Reyes', email: 'staff@demo.tillbook.app', role: 'staff' },
];

export const demoAccounts = DEMO_ACCOUNTS;

/** Create the shared demo accounts if missing, and make sure they are usable. */
export async function ensureDemoUsers() {
  const passwordHash = await hashPassword(env.DEMO_PASSWORD);
  for (const account of DEMO_ACCOUNTS) {
    await User.updateOne(
      { email: account.email },
      {
        $set: { name: account.name, role: account.role, active: true, isDemo: true },
        $setOnInsert: { passwordHash },
      },
      { upsert: true },
    );
  }
}
