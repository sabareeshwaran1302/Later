import type { Pool, PoolClient } from 'pg';
import type { AppDeps } from '../deps';
import { HttpError, badRequest, conflict, notFound } from '../lib/errors';
import { extractNotices, getPageTitle } from './extract';
import { cleanKeywordInput, matchesKeywords } from './keywords';
import { checkPage, type CheckResult } from './monitor';
import { FetchError } from './safeFetch';

type Db = Pool | PoolClient;

export interface WatchRow {
  id: number;
  pageId: number;
  url: string;
  pageTitle: string | null;
  selector: string;
  intervalMinutes: number;
  status: 'active' | 'needs_attention';
  lastCheckedAt: Date | null;
  nextCheckAt: Date | null;
  keywords: string;
  paused: boolean;
  itemCount: number;
  newCount: number;
  lastError: string | null;
}

export interface PublicPageRow {
  id: number;
  url: string;
  title: string | null;
  selector: string;
  intervalMinutes: number;
  status: 'active' | 'needs_attention';
  lastCheckedAt: Date | null;
  followers: number;
  latestNotice: string | null;
  latestNoticeAt: Date | null;
  isFollowing: boolean;
}

const WATCH_SELECT = `
  SELECT w.id, w.page_id AS "pageId", p.url, p.title AS "pageTitle", p.selector,
         p.interval_minutes AS "intervalMinutes", p.status,
         p.last_checked_at AS "lastCheckedAt", p.next_check_at AS "nextCheckAt",
         w.keywords, w.paused,
         (SELECT count(*)::int FROM items i
           WHERE i.page_id = p.id AND i.removed_at IS NULL) AS "itemCount",
         (SELECT count(*)::int FROM user_items ui
           JOIN items i2 ON i2.id = ui.item_id
           WHERE ui.user_id = w.user_id AND i2.page_id = p.id
             AND ui.state = 'new' AND i2.removed_at IS NULL) AS "newCount",
         (SELECT c.error FROM checks c
           WHERE c.page_id = p.id ORDER BY c.checked_at DESC LIMIT 1) AS "lastError"
  FROM watches w
  JOIN pages p ON p.id = w.page_id
`;

async function seedItemsForUser(db: Db, userId: number, pageId: number, keywords: string): Promise<number> {
  const items = await db.query<{ id: number; title: string; link: string }>(
    'SELECT id, title, link FROM items WHERE page_id = $1 AND removed_at IS NULL',
    [pageId],
  );
  let added = 0;
  for (const item of items.rows) {
    if (!matchesKeywords(keywords, item.title, item.link)) continue;
    const inserted = await db.query(
      "INSERT INTO user_items (user_id, item_id, state) VALUES ($1, $2, 'new') ON CONFLICT DO NOTHING",
      [userId, item.id],
    );
    added += inserted.rowCount ?? 0;
  }
  return added;
}

export async function getWatch(db: Db, userId: number, watchId: number): Promise<WatchRow> {
  const result = await db.query<WatchRow>(`${WATCH_SELECT} WHERE w.user_id = $1 AND w.id = $2`, [
    userId,
    watchId,
  ]);
  if (!result.rows[0]) throw notFound('Watch not found.');
  return result.rows[0];
}

export async function listWatches(db: Db, userId: number): Promise<WatchRow[]> {
  const result = await db.query<WatchRow>(`${WATCH_SELECT} WHERE w.user_id = $1 ORDER BY w.created_at DESC`, [
    userId,
  ]);
  return result.rows;
}

export async function createWatchFromUrl(
  deps: AppDeps,
  userId: number,
  input: { url: string; selector: string; keywords?: string; intervalMinutes?: number },
): Promise<WatchRow> {
  let fetched;
  try {
    fetched = await deps.fetcher(input.url);
  } catch (error) {
    throw badRequest(error instanceof FetchError ? error.message : 'Could not open that page.');
  }

  let notices;
  try {
    notices = extractNotices(fetched.html, input.selector, fetched.finalUrl);
  } catch {
    throw badRequest('That section was not found on the page. Pick another list.');
  }
  if (notices.length === 0) {
    throw badRequest('That section has no notices to watch. Pick another list.');
  }

  const pageTitle = getPageTitle(fetched.html) || null;
  const keywords = cleanKeywordInput(input.keywords);
  const interval = input.intervalMinutes ?? 60;
  const client = await deps.db.connect();
  let watchId = 0;

  try {
    await client.query('BEGIN');

    let page = (
      await client.query<{ id: number }>('SELECT id FROM pages WHERE url = $1 AND selector = $2 FOR UPDATE', [
        fetched.finalUrl,
        input.selector,
      ])
    ).rows[0];
    const isNewPage = !page;

    if (!page) {
      page = (
        await client.query<{ id: number }>(
          `INSERT INTO pages (url, selector, title, interval_minutes, next_check_at)
           VALUES ($1, $2, $3, $4, now() + make_interval(mins => $4))
           RETURNING id`,
          [fetched.finalUrl, input.selector, pageTitle, interval],
        )
      ).rows[0];
    }

    const existingWatch = await client.query(
      'SELECT id FROM watches WHERE user_id = $1 AND page_id = $2',
      [userId, page.id],
    );
    if (existingWatch.rowCount) {
      throw conflict('You already follow this page.');
    }

    if (isNewPage) {
      for (const notice of notices) {
        await client.query(
          `INSERT INTO items (page_id, title, link, fingerprint, deadline_hint)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (page_id, fingerprint) DO NOTHING`,
          [page.id, notice.title, notice.link, notice.fingerprint, notice.deadlineHint],
        );
      }
    }

    const watch = await client.query<{ id: number }>(
      'INSERT INTO watches (user_id, page_id, keywords) VALUES ($1, $2, $3) RETURNING id',
      [userId, page.id, keywords],
    );
    watchId = watch.rows[0].id;

    await seedItemsForUser(client, userId, page.id, keywords);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    if (error instanceof HttpError) throw error;
    if ((error as { code?: string }).code === '23505') {
      throw conflict('You already follow this page.');
    }
    throw error;
  } finally {
    client.release();
  }

  return getWatch(deps.db, userId, watchId);
}

export async function addWatchFromPage(
  deps: AppDeps,
  userId: number,
  pageId: number,
  keywordsInput?: string,
): Promise<WatchRow> {
  const page = await deps.db.query<{ id: number }>('SELECT id FROM pages WHERE id = $1', [pageId]);
  if (!page.rows[0]) throw notFound('That page is no longer listed.');

  const keywords = cleanKeywordInput(keywordsInput);
  const existing = await deps.db.query('SELECT id FROM watches WHERE user_id = $1 AND page_id = $2', [
    userId,
    pageId,
  ]);
  if (existing.rowCount) throw conflict('You already follow this page.');

  const inserted = await deps.db.query<{ id: number }>(
    'INSERT INTO watches (user_id, page_id, keywords) VALUES ($1, $2, $3) RETURNING id',
    [userId, pageId, keywords],
  );
  await seedItemsForUser(deps.db, userId, pageId, keywords);
  return getWatch(deps.db, userId, inserted.rows[0].id);
}

export async function updateWatch(
  deps: AppDeps,
  userId: number,
  watchId: number,
  input: { paused?: boolean; keywords?: string; intervalMinutes?: number },
): Promise<WatchRow> {
  const owned = await deps.db.query<{ id: number; page_id: number }>(
    'SELECT id, page_id FROM watches WHERE id = $1 AND user_id = $2',
    [watchId, userId],
  );
  const watch = owned.rows[0];
  if (!watch) throw notFound('Watch not found.');

  if (input.paused !== undefined) {
    await deps.db.query('UPDATE watches SET paused = $2 WHERE id = $1', [watchId, input.paused]);
  }

  if (input.keywords !== undefined) {
    const keywords = cleanKeywordInput(input.keywords);
    await deps.db.query('UPDATE watches SET keywords = $2 WHERE id = $1', [watchId, keywords]);
    await seedItemsForUser(deps.db, userId, watch.page_id, keywords);
  }

  if (input.intervalMinutes !== undefined) {
    await deps.db.query(
      `UPDATE pages
       SET interval_minutes = $2,
           next_check_at = LEAST(next_check_at, now() + make_interval(mins => $2))
       WHERE id = $1`,
      [watch.page_id, input.intervalMinutes],
    );
  }

  return getWatch(deps.db, userId, watchId);
}

export async function deleteWatch(deps: AppDeps, userId: number, watchId: number): Promise<void> {
  const owned = await deps.db.query<{ page_id: number }>(
    'SELECT page_id FROM watches WHERE id = $1 AND user_id = $2',
    [watchId, userId],
  );
  const watch = owned.rows[0];
  if (!watch) throw notFound('Watch not found.');

  await deps.db.query('DELETE FROM watches WHERE id = $1 AND user_id = $2', [watchId, userId]);
  await deps.db.query(
    'DELETE FROM pages WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM watches WHERE page_id = $1)',
    [watch.page_id],
  );
}

export async function triggerWatchCheck(
  deps: AppDeps,
  userId: number,
  watchId: number,
): Promise<CheckResult> {
  const owned = await deps.db.query<{ page_id: number; paused: boolean }>(
    'SELECT page_id, paused FROM watches WHERE id = $1 AND user_id = $2',
    [watchId, userId],
  );
  const watch = owned.rows[0];
  if (!watch) throw notFound('Watch not found.');
  if (watch.paused) throw badRequest('Resume this watch before checking it.');
  return checkPage(watch.page_id, deps, { manual: true });
}

export async function listPublicPages(db: Db, userId: number): Promise<PublicPageRow[]> {
  const result = await db.query<PublicPageRow>(
    `SELECT p.id, p.url, p.title, p.selector, p.interval_minutes AS "intervalMinutes",
            p.status, p.last_checked_at AS "lastCheckedAt",
            (SELECT count(*)::int FROM watches w
              WHERE w.page_id = p.id AND w.paused = false) AS followers,
            li.title AS "latestNotice", li.first_seen AS "latestNoticeAt",
            EXISTS (SELECT 1 FROM watches w2 WHERE w2.page_id = p.id AND w2.user_id = $1) AS "isFollowing"
     FROM pages p
     LEFT JOIN LATERAL (
       SELECT title, first_seen FROM items
       WHERE page_id = p.id AND removed_at IS NULL
       ORDER BY first_seen DESC LIMIT 1
     ) li ON true
     WHERE EXISTS (SELECT 1 FROM watches w3 WHERE w3.page_id = p.id)
     ORDER BY "latestNoticeAt" DESC NULLS LAST, p.created_at DESC
     LIMIT 50`,
    [userId],
  );
  return result.rows;
}
