import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { notFound } from '../lib/errors';
import { requireAuth } from '../middleware/auth';

const settingsSchema = z.object({
  emailAlerts: z.boolean(),
});

export function createSettingsRouter(deps: AppDeps): Router {
  const router = Router();
  const { db, config } = deps;
  router.use(requireAuth(config));

  router.get('/', async (req, res) => {
    const result = await db.query<{ name: string; email: string; email_alerts: boolean }>(
      'SELECT name, email, email_alerts FROM users WHERE id = $1',
      [req.userId],
    );
    const row = result.rows[0];
    if (!row) throw notFound('Account not found.');
    res.json({ name: row.name, email: row.email, emailAlerts: row.email_alerts });
  });

  router.patch('/', async (req, res) => {
    const input = settingsSchema.parse(req.body);
    const result = await db.query<{ name: string; email: string; email_alerts: boolean }>(
      'UPDATE users SET email_alerts = $2 WHERE id = $1 RETURNING name, email, email_alerts',
      [req.userId, input.emailAlerts],
    );
    const row = result.rows[0];
    if (!row) throw notFound('Account not found.');
    res.json({ name: row.name, email: row.email, emailAlerts: row.email_alerts });
  });

  return router;
}
