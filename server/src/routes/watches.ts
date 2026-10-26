import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { badRequest } from '../lib/errors';
import { requireAuth } from '../middleware/auth';
import { createLimiter } from '../middleware/rateLimit';
import {
  addWatchFromPage,
  createWatchFromUrl,
  deleteWatch,
  listWatches,
  triggerWatchCheck,
  updateWatch,
} from '../services/watches';

const createSchema = z
  .object({
    pageId: z.number().int().positive().optional(),
    url: z.string().trim().min(4).max(2048).optional(),
    selector: z.string().trim().min(1).max(500).optional(),
    keywords: z.string().max(200).optional(),
    intervalMinutes: z.number().int().min(15, 'Check at least every 15 minutes.').max(1440).optional(),
  })
  .refine((value) => value.pageId !== undefined || (Boolean(value.url) && Boolean(value.selector)), {
    message: 'Choose a page and a notice list first.',
  });

const updateSchema = z.object({
  paused: z.boolean().optional(),
  keywords: z.string().max(200).optional(),
  intervalMinutes: z.number().int().min(15, 'Check at least every 15 minutes.').max(1440).optional(),
});

function parseId(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Invalid watch id.');
  return id;
}

export function createWatchesRouter(deps: AppDeps): Router {
  const router = Router();
  const { db, config } = deps;
  router.use(requireAuth(config));
  const checkLimiter = createLimiter(config.rateLimitEnabled, {
    windowMs: 5 * 60 * 1000,
    limit: 15,
    message: 'Too many manual checks. Wait a few minutes.',
  });

  router.get('/', async (req, res) => {
    res.json({ watches: await listWatches(db, req.userId!) });
  });

  router.post('/', async (req, res) => {
    const input = createSchema.parse(req.body);
    const watch = input.pageId
      ? await addWatchFromPage(deps, req.userId!, input.pageId, input.keywords)
      : await createWatchFromUrl(deps, req.userId!, {
          url: input.url!,
          selector: input.selector!,
          keywords: input.keywords,
          intervalMinutes: input.intervalMinutes,
        });
    res.status(201).json({ watch });
  });

  router.patch('/:id', async (req, res) => {
    const input = updateSchema.parse(req.body);
    const watch = await updateWatch(deps, req.userId!, parseId(req.params.id), input);
    res.json({ watch });
  });

  router.delete('/:id', async (req, res) => {
    await deleteWatch(deps, req.userId!, parseId(req.params.id));
    res.status(204).end();
  });

  router.post('/:id/check', checkLimiter, async (req, res) => {
    const result = await triggerWatchCheck(deps, req.userId!, parseId(req.params.id));
    res.json({ result });
  });

  return router;
}
