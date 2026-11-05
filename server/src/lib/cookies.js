import { env } from '#src/config/env.js';
import { ACCESS_TTL_MS, REFRESH_TTL_MS } from './tokens.js';

export const ACCESS_COOKIE = 'tb_at';
export const REFRESH_COOKIE = 'tb_rt';
// The refresh token is only ever sent to the auth endpoints.
const REFRESH_PATH = '/api/v1/auth';

const base = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: env.COOKIE_SAMESITE,
});

/** `remember: false` makes the refresh cookie a browser-session cookie. */
export function setAuthCookies(res, { accessToken, refreshToken, remember }) {
  res.cookie(ACCESS_COOKIE, accessToken, { ...base(), path: '/', maxAge: ACCESS_TTL_MS });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...base(),
    path: REFRESH_PATH,
    ...(remember ? { maxAge: REFRESH_TTL_MS } : {}),
  });
}

export function clearAuthCookies(res) {
  res.clearCookie(ACCESS_COOKIE, { ...base(), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...base(), path: REFRESH_PATH });
}
