import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { badRequest } from '../lib/errors';
import { requireAuth } from '../middleware/auth';
import { createLimiter } from '../middleware/rateLimit';
import { findCandidateSections } from '../services/extract';
import { FetchError } from '../services/safeFetch';
import { addWatchFromPage, listPublicPages } from '../services/watches';

const previewSchema = z.object({
  url: z.string().trim().min(4, 'Enter a page link.').max(2048, 'That link is too long.'),
});

const followSchema = z.object({
  keywords: z.string().max(200).optional(),
});

function parseId(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Invalid page id.');
  return id;
}

export function createPagesRouter(deps: AppDeps): Router {
  const router = Router();
  const { config, db } = deps;
  router.use(requireAuth(config));

  const previewLimiter = createLimiter(config.rateLimitEnabled, {
    windowMs: 10 * 60 * 1000,
    limit: 30,
    message: 'Too many previews. Try again in a few minutes.',
  });

  router.post('/preview', previewLimiter, async (req, res) => {
    const input = previewSchema.parse(req.body);
    let fetched;
    try {
      fetched = await deps.fetcher(input.url);
    } catch (error) {
      throw badRequest(error instanceof FetchError ? error.message : 'Could not open that page.');
    }

    const preview = findCandidateSections(fetched.html, fetched.finalUrl);
    if (preview.candidates.length === 0) {
      throw badRequest('No list of notices was found on this page. It may need JavaScript to load.');
    }

    res.json({ url: fetched.finalUrl, title: preview.title, candidates: preview.candidates });
  });

  router.get('/', async (req, res) => {
    res.json({ pages: await listPublicPages(db, req.userId!) });
  });

  router.post('/:id/follow', async (req, res) => {
    const input = followSchema.parse(req.body ?? {});
    const watch = await addWatchFromPage(deps, req.userId!, parseId(req.params.id), input.keywords);
    res.status(201).json({ watch });
  });

  return router;
}
