import express from 'express';
import cors from 'cors';
import compression from 'compression';
import { env } from './config/env.js';
import { ensureDatabase } from './config/database.js';
import { authenticate } from './middlewares/auth.middleware.js';
import { apiNotFound, errorHandler } from './middlewares/errorHandler.middleware.js';
import healthRoutes from './modules/system/health/health.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import { createProtectedApiRouter } from './routes.js';
import { useFrontend } from './config/frontend.js';

const BODY_LIMIT = '20mb';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: env.corsOrigins, credentials: true }));
  // gzip: the shipment lists are large JSON (1,800 rows ~ 2 MB -> ~150 KB on the wire)
  app.use(compression());
  app.use(express.json({ limit: BODY_LIMIT }));
  app.use(express.urlencoded({ limit: BODY_LIMIT, extended: true }));

  app.use('/api/health', healthRoutes);
  // the database may have been down at start or dropped since: reconnect before the request reaches a query
  // (when it is still down, the query's own error answers the request)
  app.use('/api', (req, res, next) => {
    ensureDatabase().then(() => next(), () => next());
  });
  app.use('/api/auth', authRoutes);

  app.use('/api', authenticate, createProtectedApiRouter());
  app.use('/api', apiNotFound);
  // after the API: the built frontend (frontend/dist), when it exists
  useFrontend(app);
  app.use(errorHandler);
  return app;
}
