import { Router } from 'express';
import type { AppDeps } from '../deps';
import { HttpError, unauthorized } from '../lib/errors';
import { verifyToken } from '../middleware/auth';

export function createStreamRouter(deps: AppDeps): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const userId = verifyToken(token, deps.config);
    if (!userId) throw unauthorized('Log in again to get live updates.');
    if (!deps.hub) throw new HttpError(503, 'Live updates are not running.');

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const cleanup = deps.hub.subscribe(userId, res);
    req.on('close', cleanup);
  });

  return router;
}
