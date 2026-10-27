import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { badRequest, notFound } from '../lib/errors';
import { requireAuth } from '../middleware/auth';

const stateSchema = z.enum(['new', 'saved', 'applied', 'ignored']);

const updateSchema = z
  .object({
    state: stateSchema.optional(),
    deadline: z.string().nullable().optional(),
  })
  .refine((value) => value.state !== undefined || value.deadline !== undefined, {
    message: 'Nothing to update.',
  });

const ITEM_SELECT = `
  SELECT i.id, i.title, i.link, i.page_id AS "pageId",
         p.title AS "pageTitle", p.url AS "pageUrl", p.selector,
         ui.state, ui.deadline::text AS deadline,
         i.deadline_hint::text AS "deadlineHint",
         i.first_seen AS "firstSeen", i.last_seen AS "lastSeen", i.removed_at AS "removedAt"
  FROM user_items ui
  JOIN items i ON i.id = ui.item_id
  JOIN pages p ON p.id = i.page_id
`;

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function parseId(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Invalid notice id.');
  return id;
}

export function createItemsRouter(deps: AppDeps): Router {
  const router = Router();
  const { db, config } = deps;
  router.use(requireAuth(config));

  router.get('/', async (req, res) => {
    const state = req.query.state ? stateSchema.parse(req.query.state) : null;
    const keyword = typeof req.query.keyword === 'string' ? req.query.keyword.trim().slice(0, 100) : '';
    const keywordParam = keyword || null;

    const result = await db.query(
      `${ITEM_SELECT}
       WHERE ui.user_id = $1
         AND ($2::text IS NULL OR ui.state = $2)
         AND ($3::text IS NULL OR i.title ILIKE '%' || $3 || '%' OR i.link ILIKE '%' || $3 || '%')
       ORDER BY (ui.state = 'new') DESC, i.removed_at NULLS FIRST, ui.deadline NULLS LAST,
                i.first_seen DESC`,
      [req.userId, state, keywordParam],
    );
    res.json({ items: result.rows });
  });

  router.patch('/:id', async (req, res) => {
    const input = updateSchema.parse(req.body);
    const itemId = parseId(req.params.id);

    if (input.deadline !== undefined && input.deadline !== null) {
      if (!isValidDate(input.deadline)) {
        throw badRequest('Enter a valid date.');
      }
      const today = new Date().toISOString().slice(0, 10);
      if (input.deadline < today) {
        throw badRequest('The deadline cannot be in the past.');
      }
    }

    const sets: string[] = [];
    const values: unknown[] = [req.userId, itemId];
    if (input.state !== undefined) {
      values.push(input.state);
      sets.push(`state = $${values.length}`);
    }
    if (input.deadline !== undefined) {
      values.push(input.deadline);
      sets.push(`deadline = $${values.length}::date`);
    }
    sets.push('updated_at = now()');

    const updated = await db.query(
      `UPDATE user_items SET ${sets.join(', ')}
       WHERE user_id = $1 AND item_id = $2
       RETURNING item_id`,
      values,
    );
    if (!updated.rowCount) throw notFound('That notice is not on your board.');

    const result = await db.query(`${ITEM_SELECT} WHERE ui.user_id = $1 AND ui.item_id = $2`, [
      req.userId,
      itemId,
    ]);
    res.json({ item: result.rows[0] });
  });

  return router;
}
