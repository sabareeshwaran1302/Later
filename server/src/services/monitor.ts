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
