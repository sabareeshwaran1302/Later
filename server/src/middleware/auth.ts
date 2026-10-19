import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { AppConfig } from '../config';
import { unauthorized } from '../lib/errors';

export function signToken(userId: number, config: AppConfig): string {
  return jwt.sign({}, config.jwtSecret, {
    subject: String(userId),
    expiresIn: '30d',
  });
}

export function verifyToken(token: string, config: AppConfig): number | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    if (typeof payload === 'string' || !payload.sub) return null;
    const userId = Number(payload.sub);
    return Number.isInteger(userId) && userId > 0 ? userId : null;
  } catch {
    return null;
  }
}

export function requireAuth(config: AppConfig) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw unauthorized();
    }
    const userId = verifyToken(header.slice(7).trim(), config);
    if (!userId) {
      throw unauthorized('Your session has expired. Log in again.');
    }
    req.userId = userId;
    next();
  };
}
