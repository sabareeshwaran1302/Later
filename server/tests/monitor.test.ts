import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deliverPendingAlerts } from '../src/services/alerts';
import { checkPage } from '../src/services/monitor';
import { FetchError, type HtmlFetcher } from '../src/services/safeFetch';
import { createWatchFromUrl } from '../src/services/watches';
import { BASE_NOTICES, createFakeMailer, createUser, noticeHtml, resetDb, setupDb, testConfig, type FakeMailer } from './helpers';

const PAGE_URL = 'https://college.test/notices.html';
let pool: Pool;
let mailer: FakeMailer;
let state: { html: string; fail: boolean };

function makeDeps() {
  const fetcher: HtmlFetcher = async () => {
    if (state.fail) throw new FetchError('The page returned HTTP 500.', 500);
    return { html: state.html, finalUrl: PAGE_URL };
  };
  return { db: pool, config: testConfig(), mailer, fetcher };
}

async function addWatch(userId: number, keywords = '') {
  return createWatchFromUrl(makeDeps(), userId, { url: PAGE_URL, selector: '#notices', keywords });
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
  state = { html: noticeHtml(BASE_NOTICES), fail: false };
});

describe('checkPage detection', () => {
  it('adds a new notice, emails once and stays quiet on the next check', async () => {
    const user = await createUser(pool, 'one@college.test');
    const watch = await addWatch(user.id);
    expect(watch.itemCount).toBe(3);

    state.html = noticeHtml([
      ...BASE_NOTICES,
      {
        title: 'New scholarship 2027',
        href: 'https://college.test/notices/new-scholarship',
        extra: 'Last date: 10/02/2027',
      },
    ]);

    const first = await checkPage(watch.pageId, makeDeps());
    expect(first).toMatchObject({ result: 'ok', added: 1, removed: 0, alerts: 1, itemsFound: 4 });
    expect(mailer.messages).toHaveLength(1);
    expect(mailer.messages[0].subject).toBe('New notice: New scholarship 2027');
    // Email body shows the suggested last date from the notice text.
    expect(mailer.messages[0].text).toContain('10 Feb 2027');

    const alert = await pool.query('SELECT sent_at, attempts FROM alerts');
    expect(alert.rowCount).toBe(1);
    expect(alert.rows[0].sent_at).not.toBeNull();

    const second = await checkPage(watch.pageId, makeDeps());
    expect(second).toMatchObject({ result: 'ok', added: 0, removed: 0, alerts: 0 });
    expect(mailer.messages).toHaveLength(1);
    const alerts = await pool.query('SELECT id FROM alerts');
    expect(alerts.rowCount).toBe(1);
  });

  it('ignores a changed visitor counter and a different notice order', async () => {
    const user = await createUser(pool, 'one@college.test');
    const watch = await addWatch(user.id);

    state.html = noticeHtml(BASE_NOTICES, { counter: 99999 });
    const counter = await checkPage(watch.pageId, makeDeps());
    expect(counter).toMatchObject({ result: 'ok', added: 0, removed: 0, alerts: 0 });

    state.html = noticeHtml([...BASE_NOTICES].reverse());
    const reorder = await checkPage(watch.pageId, makeDeps());
    expect(reorder).toMatchObject({ result: 'ok', added: 0, removed: 0, alerts: 0 });
    expect(mailer.messages).toHaveLength(0);
  });

  it('marks a missing notice as removed without emailing', async () => {
    const user = await createUser(pool, 'one@college.test');
    const watch = await addWatch(user.id);

    state.html = noticeHtml(BASE_NOTICES.slice(0, 2));
    const result = await checkPage(watch.pageId, makeDeps());
    expect(result).toMatchObject({ result: 'ok', added: 0, removed: 1, alerts: 0 });
    expect(mailer.messages).toHaveLength(0);

    const removed = await pool.query('SELECT title FROM items WHERE removed_at IS NOT NULL');
    expect(removed.rowCount).toBe(1);
    expect(removed.rows[0].title).toBe('Lab allocation for second year');
  });

  it('keeps old notices when the page returns an error, then marks needs attention', async () => {
    const user = await createUser(pool, 'one@college.test');
    const watch = await addWatch(user.id);
    state.fail = true;

    const first = await checkPage(watch.pageId, makeDeps());
    expect(first.result).toBe('error');
    expect(first.error).toMatch(/HTTP 500/);

    let page = await pool.query('SELECT status, fail_count FROM pages WHERE id = $1', [watch.pageId]);
    expect(page.rows[0]).toMatchObject({ status: 'active', fail_count: 1 });

    await checkPage(watch.pageId, makeDeps());
    await checkPage(watch.pageId, makeDeps());
    page = await pool.query('SELECT status, fail_count FROM pages WHERE id = $1', [watch.pageId]);
    expect(page.rows[0]).toMatchObject({ status: 'needs_attention', fail_count: 3 });

    const activeItems = await pool.query('SELECT id FROM items WHERE removed_at IS NULL');
    expect(activeItems.rowCount).toBe(3);
    expect(mailer.messages).toHaveLength(0);

    state.fail = false;
    const manual = await checkPage(watch.pageId, makeDeps(), { manual: true });
    expect(manual.result).toBe('ok');
    page = await pool.query('SELECT status, fail_count FROM pages WHERE id = $1', [watch.pageId]);
    expect(page.rows[0]).toMatchObject({ status: 'active', fail_count: 0 });
  });

  it('reports a layout break as a fault and does not remove notices', async () => {
    const user = await createUser(pool, 'one@college.test');
    const watch = await addWatch(user.id);

    state.html = '<html><head><title>Changed</title></head><body><div id="other"><a href="/menu">Menu</a></div></body></html>';
    const broken = await checkPage(watch.pageId, makeDeps());
    expect(broken.result).toBe('fault');
    expect(broken.error).toMatch(/layout may have changed/i);
    expect(mailer.messages).toHaveLength(0);

    const page = await pool.query('SELECT status FROM pages WHERE id = $1', [watch.pageId]);
    expect(page.rows[0].status).toBe('needs_attention');
    const activeItems = await pool.query('SELECT id FROM items WHERE removed_at IS NULL');
    expect(activeItems.rowCount).toBe(3);

    state.html = noticeHtml([]);
    const manualEmpty = await checkPage(watch.pageId, makeDeps(), { manual: true });
    expect(manualEmpty.result).toBe('fault');
    const stillActive = await pool.query('SELECT id FROM items WHERE removed_at IS NULL');
    expect(stillActive.rowCount).toBe(3);

    state.html = noticeHtml(BASE_NOTICES);
    const recovered = await checkPage(watch.pageId, makeDeps(), { manual: true });
    expect(recovered.result).toBe('ok');
  });

  it('checks a shared page once and respects each follower keywords', async () => {
    const one = await createUser(pool, 'one@college.test');
    const two = await createUser(pool, 'two@college.test');
    const watchOne = await addWatch(one.id, 'scholarship');
    const watchTwo = await addWatch(two.id, 'internship');
    expect(watchTwo.pageId).toBe(watchOne.pageId);

    state.html = noticeHtml([
      ...BASE_NOTICES,
      { title: 'Scholarship deadline extended', href: 'https://college.test/notices/s1' },
      { title: 'Internship fair 2027', href: 'https://college.test/notices/i1' },
    ]);

    const result = await checkPage(watchOne.pageId, makeDeps());
    expect(result).toMatchObject({ result: 'ok', added: 2, alerts: 2 });
    expect(mailer.messages).toHaveLength(2);
    expect(mailer.messages.map((message) => message.to).sort()).toEqual([
      'one@college.test',
      'two@college.test',
    ]);
    expect(mailer.messages.find((m) => m.to === 'one@college.test')?.subject).toContain('Scholarship');
    expect(mailer.messages.find((m) => m.to === 'two@college.test')?.subject).toContain('Internship');

    const pages = await pool.query('SELECT id FROM pages');
    expect(pages.rowCount).toBe(1);
  });

  it('skips a page that another worker has locked', async () => {
    const user = await createUser(pool, 'one@college.test');
    const watch = await addWatch(user.id);
    await pool.query("UPDATE pages SET locked_until = now() + interval '1 minute' WHERE id = $1", [
      watch.pageId,
    ]);
    const result = await checkPage(watch.pageId, makeDeps());
    expect(result.result).toBe('locked');
  });
});

describe('email retries', () => {
  it('keeps a failed alert and sends it on a later retry', async () => {
    const user = await createUser(pool, 'one@college.test');
    const watch = await addWatch(user.id);
    mailer.failNext = 1;

    state.html = noticeHtml([
      ...BASE_NOTICES,
      { title: 'Retry scholarship', href: 'https://college.test/notices/retry' },
    ]);
    const result = await checkPage(watch.pageId, makeDeps());
    expect(result.alerts).toBe(1);
    expect(mailer.messages).toHaveLength(0);

    let alert = await pool.query('SELECT sent_at, attempts, last_error FROM alerts');
    expect(alert.rows[0].sent_at).toBeNull();
    expect(alert.rows[0].attempts).toBe(1);
    expect(alert.rows[0].last_error).toMatch(/SMTP unavailable/);

    const tooSoon = await deliverPendingAlerts(makeDeps());
    expect(tooSoon).toBe(0);

    await pool.query("UPDATE alerts SET last_attempt_at = now() - interval '10 minutes'");
    const sent = await deliverPendingAlerts(makeDeps());
    expect(sent).toBe(1);
    expect(mailer.messages).toHaveLength(1);
    alert = await pool.query('SELECT sent_at, attempts FROM alerts');
    expect(alert.rows[0].sent_at).not.toBeNull();
    expect(alert.rows[0].attempts).toBe(2);
  });
});
