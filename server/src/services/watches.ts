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
