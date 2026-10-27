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
