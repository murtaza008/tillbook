import pino from 'pino';
import { env } from '#src/config/env.js';

export const logger = pino({
  level: env.isTest ? 'silent' : env.LOG_LEVEL,
  redact: [
    'req.headers.cookie',
    'req.headers.authorization',
    'req.headers["x-demo-reset-key"]',
    'res.headers["set-cookie"]',
  ],
  transport:
    env.NODE_ENV === 'development'
      ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss' } }
      : undefined,
});
