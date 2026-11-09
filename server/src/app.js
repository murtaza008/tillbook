import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from '#src/config/env.js';
import { logger } from '#src/lib/logger.js';
import { errorHandler, notFoundHandler } from '#src/middleware/error.js';
import { apiRouter } from '#src/routes/index.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  // Needed for secure cookies and per-visitor rate limits. See TRUST_PROXY in config/env.js.
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    }),
  );
  app.use(compression());
  // Import previews carry up to 2,000 parsed rows; everything else stays small.
  app.use('/api/v1/import', express.json({ limit: '5mb' }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === '/api/v1/health' },
      // The visitor's IP as rate limits see it: shows whether TRUST_PROXY is right.
      customProps: (req) => ({ clientIp: req.ip }),
      customLogLevel: (_req, res, err) =>
        err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
    }),
  );

  app.use('/api/v1', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
