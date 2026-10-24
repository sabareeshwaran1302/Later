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
