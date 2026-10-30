import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runReminders } from '../src/services/reminders';
import { addWatchFromPage, createWatchFromUrl } from '../src/services/watches';
import type { HtmlFetcher } from '../src/services/safeFetch';
import { BASE_NOTICES, createFakeMailer, createUser, noticeHtml, resetDb, setupDb, testConfig, type FakeMailer } from './helpers';

const PAGE_URL = 'https://college.test/notices.html';
let pool: Pool;
let mailer: FakeMailer;

function makeDeps() {
  const fetcher: HtmlFetcher = async () => ({ html: noticeHtml(BASE_NOTICES), finalUrl: PAGE_URL });
  return { db: pool, config: testConfig(), mailer, fetcher };
}

beforeAll(async () => {
  pool = await setupDb();
});

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await resetDb(pool);
  mailer = createFakeMailer();
});

describe('deadline reminders', () => {
  it('creates 7 day and 1 day reminders once and ignores ignored notices', async () => {
    const user = await createUser(pool, 'one@college.test');
    const deps = makeDeps();
    const watch = await createWatchFromUrl(deps, user.id, {
      url: PAGE_URL,
      selector: '#notices',
    });
    const items = await pool.query<{ id: number }>('SELECT id FROM items ORDER BY id');
    expect(items.rowCount).toBe(3);
    const [first, second, third] = items.rows.map((row) => row.id);

    await pool.query(
      "UPDATE user_items SET deadline = CURRENT_DATE + 7, state = 'saved' WHERE user_id = $1 AND item_id = $2",
      [user.id, first],
    );
    await pool.query('UPDATE user_items SET deadline = CURRENT_DATE + 1 WHERE user_id = $1 AND item_id = $2', [
      user.id,
      second,
    ]);
    await pool.query(
      "UPDATE user_items SET deadline = CURRENT_DATE + 1, state = 'ignored' WHERE user_id = $1 AND item_id = $2",
      [user.id, third],
    );

    const created = await runReminders(deps);
    expect(created).toBe(2);
    expect(mailer.messages).toHaveLength(2);
    const subjects = mailer.messages.map((message) => message.subject);
    expect(subjects.some((subject) => subject.startsWith('Closes in 7 days:'))).toBe(true);
    expect(subjects.some((subject) => subject.startsWith('Closes tomorrow:'))).toBe(true);

    const alerts = await pool.query<{ type: string }>('SELECT type FROM alerts ORDER BY type');
    expect(alerts.rows.map((row) => row.type)).toEqual(['reminder_1', 'reminder_7']);

    const again = await runReminders(deps);
    expect(again).toBe(0);
    expect(mailer.messages).toHaveLength(2);
    expect(watch.pageId).toBeGreaterThan(0);
  });
});
