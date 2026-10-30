import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { HtmlFetcher } from '../src/services/safeFetch';
import { runSchedulerOnce } from '../src/services/scheduler';
import { createWatchFromUrl, updateWatch } from '../src/services/watches';
import { BASE_NOTICES, createFakeMailer, createUser, noticeHtml, resetDb, setupDb, testConfig } from './helpers';

const PAGE_URL = 'https://college.test/notices.html';
let pool: Pool;

function makeDeps() {
  const fetcher: HtmlFetcher = async () => ({ html: noticeHtml(BASE_NOTICES), finalUrl: PAGE_URL });
  return { db: pool, config: testConfig(), mailer: createFakeMailer(), fetcher };
}

beforeAll(async () => {
  pool = await setupDb();
});

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await resetDb(pool);
});

describe('scheduler', () => {
  it('checks only due pages with an active follower', async () => {
    const user = await createUser(pool, 'one@college.test');
    const deps = makeDeps();

    const first = await createWatchFromUrl(deps, user.id, {
      url: PAGE_URL,
      selector: '#notices',
    });
    const second = await createWatchFromUrl(deps, user.id, {
      url: PAGE_URL,
      selector: '#links',
    });
    await updateWatch(deps, user.id, second.id, { paused: true });

    // The second page has a selectable list, but its only watch is paused.
    const pausedPageId = second.pageId;
    await pool.query(
      "UPDATE pages SET next_check_at = now() - interval '5 minutes' WHERE id = ANY($1::int[])",
      [[first.pageId, pausedPageId]],
    );

    const results = await runSchedulerOnce(deps);
    expect(results).toHaveLength(1);
    expect(results[0].pageId).toBe(first.pageId);
    expect(results[0].result).toBe('ok');

    const pausedPage = await pool.query('SELECT last_checked_at FROM pages WHERE id = $1', [
      pausedPageId,
    ]);
    expect(pausedPage.rows[0].last_checked_at).toBeNull();
  });

  it('returns an empty list when nothing is due', async () => {
    const deps = makeDeps();
    const results = await runSchedulerOnce(deps);
    expect(results).toEqual([]);
  });
});
