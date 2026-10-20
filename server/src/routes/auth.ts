import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { conflict, unauthorized } from '../lib/errors';
import { requireAuth, signToken } from '../middleware/auth';
import { createLimiter } from '../middleware/rateLimit';

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  email_alerts: boolean;
}

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(80, 'That name is too long.'),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(254),
  password: z
    .string()
    .min(8, 'Use at least 8 characters for the password.')
    .max(100, 'That password is too long.'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.').max(100),
});

function toUser(row: UserRow) {
  return { id: row.id, name: row.name, email: row.email, emailAlerts: row.email_alerts };
}

export function createAuthRouter(deps: AppDeps): Router {
  const router = Router();
  const { db, config } = deps;
  const authLimiter = createLimiter(config.rateLimitEnabled, {
    windowMs: 15 * 60 * 1000,
    limit: 30,
    message: 'Too many attempts. Try again in a few minutes.',
  });

  router.post('/register', authLimiter, async (req, res) => {
    const input = registerSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 10);

    try {
      const result = await db.query<UserRow>(
        `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id, name, email, password_hash, email_alerts`,
        [input.name, input.email, passwordHash],
      );
      const user = result.rows[0];
      res.status(201).json({ token: signToken(user.id, config), user: toUser(user) });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw conflict('An account with this email already exists.');
      }
      throw error;
    }
  });

  router.post('/login', authLimiter, async (req, res) => {
    const input = loginSchema.parse(req.body);
    const result = await db.query<UserRow>(
      'SELECT id, name, email, password_hash, email_alerts FROM users WHERE email = $1',
      [input.email],
    );
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(input.password, user.password_hash))) {
      throw unauthorized('Email or password is wrong.');
    }
    res.json({ token: signToken(user.id, config), user: toUser(user) });
  });

  router.get('/me', requireAuth(config), async (req, res) => {
    const result = await db.query<UserRow>(
      'SELECT id, name, email, password_hash, email_alerts FROM users WHERE id = $1',
      [req.userId],
    );
    const user = result.rows[0];
    if (!user) throw unauthorized('Your session has expired. Log in again.');
    res.json({ user: toUser(user) });
  });

  return router;
}
