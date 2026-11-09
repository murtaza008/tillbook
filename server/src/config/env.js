import { z } from 'zod';

const bool = (fallback) =>
  z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((value) => (value === undefined ? fallback : value === 'true' || value === '1'));

const NODE_ENV = process.env.NODE_ENV ?? 'development';
const isProd = NODE_ENV === 'production';
const isTest = NODE_ENV === 'test';

// Tests get throwaway secrets; dev and prod must set real ones.
const secret = (name) =>
  isTest
    ? z.string().default(`test-${name}-secret-that-is-long-enough-123`)
    : z.string().min(32, `${name} must be at least 32 characters`);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().optional(),
  // Used when the URI has no database path (Atlas copy-paste strings usually don't).
  MONGODB_DB: z.string().default('tillbook'),
  CLIENT_ORIGIN: z
    .string()
    .default('http://localhost:5173')
    .transform((value) => value.split(',').map((origin) => origin.trim().replace(/\/$/, ''))),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  JWT_ACCESS_SECRET: secret('JWT_ACCESS_SECRET'),
  JWT_REFRESH_SECRET: secret('JWT_REFRESH_SECRET'),
  ACCESS_TOKEN_MINUTES: z.coerce.number().int().positive().default(15),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().positive().default(7),
  BCRYPT_ROUNDS: z.coerce
    .number()
    .int()
    .min(4)
    .max(15)
    .default(isTest ? 4 : 12),
  // "none" is needed only if the client and API live on different sites.
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_SECURE: bool(isProd),
  // Proxies in front of the API whose X-Forwarded-For entries are trusted, so rate limits
  // see each visitor's IP. 1 = the platform's own edge (Vercel, Render, Railway). 2 = another
  // proxy in front of that, e.g. a separate front-end host rewriting /api to the API.
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  AUTH_RATE_LIMIT: z.coerce
    .number()
    .int()
    .positive()
    .default(isTest ? 10_000 : 20),

  // Public demo: enables "Try as Admin/Staff" and creates the demo accounts on start.
  DEMO_MODE: bool(false),
  DEMO_PASSWORD: z.string().min(8).default('tillbook-demo'),
  // Secret for POST /api/v1/demo/reset (header X-Demo-Reset-Key). Unset: see CRON_SECRET.
  DEMO_RESET_KEY: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().min(24, 'Use at least 24 characters').optional(),
  ),
  // Vercel Cron sends this as "Authorization: Bearer …" to GET /demo/reset. Used as the
  // reset key when DEMO_RESET_KEY isn't set, so a Vercel deploy needs only this one.
  CRON_SECRET: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().min(24, 'Use at least 24 characters').optional(),
  ),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:\n' + z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = Object.freeze({ ...parsed.data, isProd, isTest });
