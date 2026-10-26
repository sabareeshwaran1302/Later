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
