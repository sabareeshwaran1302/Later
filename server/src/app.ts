import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { ZodError } from 'zod';
import type { AppDeps } from './deps';
import { HttpError } from './lib/errors';
import { createAuthRouter } from './routes/auth';
import { createItemsRouter } from './routes/items';
import { createPagesRouter } from './routes/pages';
import { createSettingsRouter } from './routes/settings';
import { createStreamRouter } from './routes/stream';
import { createWatchesRouter } from './routes/watches';

const here = path.dirname(fileURLToPath(import.meta.url));

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/auth', createAuthRouter(deps));
  app.use('/api/settings', createSettingsRouter(deps));
  app.use('/api/pages', createPagesRouter(deps));
  app.use('/api/watches', createWatchesRouter(deps));
  app.use('/api/items', createItemsRouter(deps));
  app.use('/api/stream', createStreamRouter(deps));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  const demoDir = path.resolve(here, '../../demo');
  if (fs.existsSync(demoDir)) {
    app.use('/demo', express.static(demoDir));
  }

  const webDist = path.resolve(here, '../../web/dist');
  if (fs.existsSync(path.join(webDist, 'index.html'))) {
    app.use(express.static(webDist));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        res.sendFile(path.join(webDist, 'index.html'));
        return;
      }
      next();
    });
  }
