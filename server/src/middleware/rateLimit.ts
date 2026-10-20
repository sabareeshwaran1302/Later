import rateLimit from 'express-rate-limit';
import type { RequestHandler } from 'express';

export function createLimiter(
  enabled: boolean,
  options: { windowMs: number; limit: number; message: string },
): RequestHandler {
  if (!enabled) {
    return (_req, _res, next) => next();
  }
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: options.message },
  });
}
