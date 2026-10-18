import type { Pool } from 'pg';
import type { AppConfig } from '../config';
import { extractNotices, type NoticeDraft } from './extract';
import { publishEvents, type LiveEvent } from './events';
import { matchesKeywords } from './keywords';
import { deliverPendingAlerts, type MailerDeps } from './alerts';
import { FetchError, type HtmlFetcher } from './safeFetch';

export interface MonitorDeps extends MailerDeps {
  db: Pool;
  config: AppConfig;
  fetcher: HtmlFetcher;
}

export interface CheckResult {
  result: 'ok' | 'error' | 'fault' | 'locked';
  itemsFound: number;
  added: number;
  removed: number;
  alerts: number;
  error?: string;
}

interface PageRow {
  id: number;
  url: string;
  selector: string;
  interval_minutes: number;
  fail_count: number;
}

interface FailureOptions {
  pageId: number;
  message: string;
  kind: 'error' | 'fault';
  failCount: number;
  attention: boolean;
  delayMinutes: number;
}

async function recordFailure(deps: MonitorDeps, options: FailureOptions): Promise<CheckResult> {
  const nextStatus = options.attention ? 'needs_attention' : 'active';
  await deps.db.query(
    `UPDATE pages
     SET fail_count = $2, status = $3, last_checked_at = now(),
         next_check_at = now() + make_interval(mins => $4), locked_until = NULL
     WHERE id = $1`,
    [options.pageId, options.failCount, nextStatus, options.delayMinutes],
  );
  await deps.db.query('INSERT INTO checks (page_id, result, error) VALUES ($1, $2, $3)', [
    options.pageId,
    options.kind,
    options.message.slice(0, 500),
  ]);

  if (nextStatus === 'needs_attention') {
    const followers = await deps.db.query<{ user_id: number }>(
      'SELECT user_id FROM watches WHERE page_id = $1 AND paused = false',
      [options.pageId],
    );
    await publishEvents(
      deps.db,
      followers.rows.map((row) => ({
        type: 'watch' as const,
        userId: row.user_id,
        pageId: options.pageId,
        status: nextStatus,
      })),
    );
  }

  return { result: options.kind, itemsFound: 0, added: 0, removed: 0, alerts: 0, error: options.message };
}

/**
 * Checks one page and saves all changes in a single transaction.
 * The page row is locked first so two workers never check it together.
 */
export async function checkPage(
  pageId: number,
  deps: MonitorDeps,
  options: { manual?: boolean } = {},
): Promise<CheckResult> {
  const claim = await deps.db.query<PageRow>(
    `UPDATE pages
     SET locked_until = now() + interval '2 minutes'
     WHERE id = $1 AND ($2::boolean OR status = 'active')
       AND (locked_until IS NULL OR locked_until < now())
       AND EXISTS (SELECT 1 FROM watches w WHERE w.page_id = pages.id AND w.paused = false)
     RETURNING id, url, selector, interval_minutes, fail_count`,
    [pageId, options.manual === true],
  );

  if (claim.rowCount === 0) {
    return { result: 'locked', itemsFound: 0, added: 0, removed: 0, alerts: 0 };
  }

  const page = claim.rows[0];

  let fetched;
  try {
    fetched = await deps.fetcher(page.url);
  } catch (error) {
    const message = error instanceof FetchError ? error.message : 'Could not open the page.';
    const failCount = page.fail_count + 1;
    const delay = Math.min(60, 5 * 2 ** (failCount - 1));
    return recordFailure(deps, {
      pageId,
      message,
      kind: 'error',
      failCount,
      attention: failCount >= 3,
      delayMinutes: delay,
    });
  }

  let notices: NoticeDraft[];
  try {
    notices = extractNotices(fetched.html, page.selector, fetched.finalUrl);
  } catch (error) {
    const failCount = page.fail_count + 1;
    return recordFailure(deps, {
      pageId,
      message: 'The saved notice list was not found on the page. The layout may have changed.',
      kind: 'fault',
      failCount,
      attention: true,
      delayMinutes: 15,
    });
  }

  const beforeRows = await deps.db.query<{ id: number }>(
    'SELECT id FROM items WHERE page_id = $1 AND removed_at IS NULL',
    [pageId],
  );
  if (notices.length === 0 && beforeRows.rows.length > 0) {
    return recordFailure(deps, {
      pageId,
      message: 'No notices were found where the page had some before. The layout may have changed.',
      kind: 'fault',
      failCount: page.fail_count + 1,
      attention: true,
      delayMinutes: 15,
    });
  }

  const client = await deps.db.connect();
  const newItems: Array<{ id: number; title: string; link: string; deadlineHint: string | null }> = [];
  const removedItems: Array<{ id: number; title: string }> = [];
  const liveEvents: LiveEvent[] = [];
  let alertsCreated = 0;

  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM pages WHERE id = $1 FOR UPDATE', [pageId]);

    const existing = await client.query<{
      id: number;
      fingerprint: string;
      title: string;
      removed_at: Date | null;
    }>('SELECT id, fingerprint, title, removed_at FROM items WHERE page_id = $1 FOR UPDATE', [pageId]);
    const byFingerprint = new Map(existing.rows.map((row) => [row.fingerprint, row]));

    const draftsByFingerprint = new Map(notices.map((notice) => [notice.fingerprint, notice]));
    for (const row of existing.rows) {
      if (!row.removed_at && !draftsByFingerprint.has(row.fingerprint)) {
        removedItems.push({ id: row.id, title: row.title });
      }
    }

    for (const draft of notices) {
      const found = byFingerprint.get(draft.fingerprint);
      if (found) {
        await client.query(
          `UPDATE items
           SET title = $2, link = $3, deadline_hint = $4, last_seen = now(), removed_at = NULL
           WHERE id = $1`,
          [found.id, draft.title, draft.link, draft.deadlineHint],
        );
      } else {
        const inserted = await client.query<{ id: number }>(
          `INSERT INTO items (page_id, title, link, fingerprint, deadline_hint)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [pageId, draft.title, draft.link, draft.fingerprint, draft.deadlineHint],
        );
        newItems.push({
          id: inserted.rows[0].id,
          title: draft.title,
          link: draft.link,
          deadlineHint: draft.deadlineHint,
        });
      }
    }

    if (removedItems.length) {
      await client.query('UPDATE items SET removed_at = now() WHERE id = ANY($1::int[])', [
        removedItems.map((item) => item.id),
      ]);
    }

    const followers = await client.query<{ user_id: number; keywords: string }>(
      'SELECT user_id, keywords FROM watches WHERE page_id = $1 AND paused = false',
      [pageId],
    );
