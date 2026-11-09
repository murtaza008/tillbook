import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '#src/config/env.js';

const ISSUER = 'tillbook';

export const ACCESS_TTL_MS = env.ACCESS_TOKEN_MINUTES * 60_000;
export const REFRESH_TTL_MS = env.REFRESH_TOKEN_DAYS * 24 * 60 * 60_000;

export function signAccessToken(user) {
  return jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, {
    subject: String(user._id ?? user.id),
    expiresIn: Math.floor(ACCESS_TTL_MS / 1000),
    issuer: ISSUER,
    audience: 'access',
  });
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: ISSUER, audience: 'access' });
}

/**
 * A one-minute ticket for the Socket.IO handshake. In production the client and API sit on
 * different hosts and websockets can't go through the client's /api rewrite, so the socket
 * connects to the API directly, where the cookie isn't sent. The client gets a ticket
 * through the rewrite (cookie-authenticated) and hands it over in the handshake instead.
 */
export function signRealtimeTicket(user) {
  return jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, {
    subject: String(user._id ?? user.id),
    expiresIn: 60,
    issuer: ISSUER,
    audience: 'realtime',
  });
}

export function verifyRealtimeTicket(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: ISSUER, audience: 'realtime' });
}

export function signRefreshToken({ userId, sessionId, jti }) {
  return jwt.sign({ sid: String(sessionId) }, env.JWT_REFRESH_SECRET, {
    subject: String(userId),
    jwtid: jti,
    expiresIn: Math.floor(REFRESH_TTL_MS / 1000),
    issuer: ISSUER,
    audience: 'refresh',
  });
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, env.JWT_REFRESH_SECRET, { issuer: ISSUER, audience: 'refresh' });
}

export const newJti = () => crypto.randomUUID();

export const hashToken = (value) => crypto.createHash('sha256').update(value).digest('hex');
