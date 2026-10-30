import request from 'supertest';
import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createFetcher } from '../src/services/safeFetch';
import {
  BASE_NOTICES,
  createFakeMailer,
  noticeHtml,
  resetDb,
  setupDb,
  startNoticeServer,
  testConfig,
  type TestNoticeServer,
} from './helpers';

let pool: Pool;
let server: TestNoticeServer;

function makeApp(allowPrivateHosts = true) {
  const config = testConfig({ allowPrivateHosts });
  const mailer = createFakeMailer();
  const app = createApp({ db: pool, config, mailer, fetcher: createFetcher(config) });
  return { app, mailer };
}

async function register(app: ReturnType<typeof makeApp>['app'], email = 'student@college.test') {
  const response = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Test Student', email, password: 'strongpass1' });
  return response.body.token as string;
}

function futureDate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

beforeAll(async () => {
  pool = await setupDb();
  server = await startNoticeServer(noticeHtml(BASE_NOTICES));
});

afterAll(async () => {
  await server.close();
  await pool.end();
});

beforeEach(async () => {
  await resetDb(pool);
  server.setHtml(noticeHtml(BASE_NOTICES));
});

describe('preview and watch creation', () => {
  it('previews candidate notice lists for a public page', async () => {
    const { app } = makeApp();
    const token = await register(app);
    const response = await request(app)
      .post('/api/pages/preview')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: server.url });

    expect(response.status).toBe(200);
    expect(response.body.title).toBe('Test College Notices');
    expect(response.body.candidates[0].selector).toBe('[id="notices"]');
    expect(response.body.candidates[0].count).toBe(3);
    expect(response.body.url).toBe(server.url);
  });

  it('rejects a local page when private hosts are not allowed', async () => {
    const { app } = makeApp(false);
    const token = await register(app);
    const response = await request(app)
      .post('/api/pages/preview')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: server.url });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/not public/i);
  });

  it('creates a watch from a selector and seeds notices with keyword filtering', async () => {
    const { app } = makeApp();
    const token = await register(app);
    const created = await request(app)
      .post('/api/watches')
      .set('Authorization', `Bearer ${token}`)
      .send({
        url: server.url,
        selector: '[id="notices"]',
        keywords: 'scholarship',
        intervalMinutes: 30,
      });

    expect(created.status).toBe(201);
    expect(created.body.watch).toMatchObject({
      url: server.url,
      selector: '[id="notices"]',
      keywords: 'scholarship',
      intervalMinutes: 30,
      itemCount: 3,
      newCount: 1,
      status: 'active',
      paused: false,
    });

    const items = await request(app).get('/api/items').set('Authorization', `Bearer ${token}`);
    expect(items.status).toBe(200);
    expect(items.body.items).toHaveLength(1);
    expect(items.body.items[0].title).toContain('National Scholarship');
    expect(items.body.items[0].deadlineHint).toBe('2027-01-15');
    expect(items.body.items[0].state).toBe('new');

    const duplicate = await request(app)
      .post('/api/watches')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: server.url, selector: '[id="notices"]' });
    expect(duplicate.status).toBe(409);
  });

  it('refuses a selector that has no notices', async () => {
    const { app } = makeApp();
    const token = await register(app);
    const response = await request(app)
      .post('/api/watches')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: server.url, selector: '#links' });
    // #links has one link, so the watch is allowed. A missing selector is the failure case.
    expect(response.status).toBe(201);

    const missing = await request(app)
      .post('/api/watches')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: server.url, selector: '#nothing-here' });
    expect(missing.status).toBe(400);
    expect(missing.body.error).toMatch(/not found/i);
  });
});

describe('manual check, alerts and board', () => {
  it('sends one email for a new notice and none on the next check', async () => {
    const { app, mailer } = makeApp();
    const token = await register(app);
    const created = await request(app)
      .post('/api/watches')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: server.url, selector: '[id="notices"]', keywords: 'scholarship' });
    const watchId = created.body.watch.id;

    server.setHtml(
      noticeHtml([
        ...BASE_NOTICES,
        {
          title: 'Scholarship for girls 2027',
          href: 'https://college.test/notices/scholarship-girls',
          extra: 'Last date: 10/02/2027',
        },
        { title: 'Sports meet trials', href: 'https://college.test/notices/sports' },
      ]),
    );

    const check = await request(app)
      .post(`/api/watches/${watchId}/check`)
      .set('Authorization', `Bearer ${token}`);
    expect(check.status).toBe(200);
    expect(check.body.result).toMatchObject({ result: 'ok', itemsFound: 5, added: 2, alerts: 1 });
    expect(mailer.messages).toHaveLength(1);
    expect(mailer.messages[0].to).toBe('student@college.test');
    expect(mailer.messages[0].subject).toBe('New notice: Scholarship for girls 2027');

    const items = await request(app).get('/api/items').set('Authorization', `Bearer ${token}`);
    expect(items.body.items).toHaveLength(2);

    const second = await request(app)
      .post(`/api/watches/${watchId}/check`)
      .set('Authorization', `Bearer ${token}`);
    expect(second.body.result).toMatchObject({ result: 'ok', added: 0, alerts: 0 });
    expect(mailer.messages).toHaveLength(1);
  });

  it('updates state and deadline on a notice and validates the date', async () => {
    const { app } = makeApp();
    const token = await register(app);
    await request(app)
      .post('/api/watches')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: server.url, selector: '[id="notices"]' });
    const items = await request(app).get('/api/items').set('Authorization', `Bearer ${token}`);
    const itemId = items.body.items[0].id;

    const deadline = futureDate(10);
    const saved = await request(app)
      .patch(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ state: 'saved', deadline });
    expect(saved.status).toBe(200);
    expect(saved.body.item.state).toBe('saved');
    expect(saved.body.item.deadline).toBe(deadline);

    const onlySaved = await request(app)
      .get('/api/items?state=saved')
      .set('Authorization', `Bearer ${token}`);
    expect(onlySaved.body.items).toHaveLength(1);

    const past = await request(app)
      .patch(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deadline: '2020-01-01' });
    expect(past.status).toBe(400);
    expect(past.body.error).toMatch(/past/i);

    const badDate = await request(app)
      .patch(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deadline: '2027-02-31' });
    expect(badDate.status).toBe(400);

    const cleared = await request(app)
      .patch(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deadline: null });
    expect(cleared.body.item.deadline).toBeNull();
  });

  it('pauses, resumes and deletes a watch', async () => {
    const { app } = makeApp();
    const token = await register(app);
    const created = await request(app)
      .post('/api/watches')
      .set('Authorization', `Bearer ${token}`)
      .send({ url: server.url, selector: '[id="notices"]' });
    const watchId = created.body.watch.id;

    const paused = await request(app)
      .patch(`/api/watches/${watchId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ paused: true });
    expect(paused.body.watch.paused).toBe(true);

    const blocked = await request(app)
      .post(`/api/watches/${watchId}/check`)
      .set('Authorization', `Bearer ${token}`);
    expect(blocked.status).toBe(400);
    expect(blocked.body.error).toMatch(/resume/i);

    const resumed = await request(app)
      .patch(`/api/watches/${watchId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ paused: false });
    expect(resumed.body.watch.paused).toBe(false);

    const removed = await request(app)
      .delete(`/api/watches/${watchId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(removed.status).toBe(204);

    const watches = await request(app).get('/api/watches').set('Authorization', `Bearer ${token}`);
    expect(watches.body.watches).toHaveLength(0);
    const publicPages = await request(app).get('/api/pages').set('Authorization', `Bearer ${token}`);
    expect(publicPages.body.pages).toHaveLength(0);
  });
});

describe('public pages', () => {
  it('lets a second student follow a shared page and seeds existing notices', async () => {
    const { app } = makeApp();
    const tokenOne = await register(app, 'one@college.test');
    const tokenTwo = await register(app, 'two@college.test');

    await request(app)
      .post('/api/watches')
      .set('Authorization', `Bearer ${tokenOne}`)
      .send({ url: server.url, selector: '[id="notices"]', keywords: 'scholarship' });

    const before = await request(app).get('/api/pages').set('Authorization', `Bearer ${tokenTwo}`);
    expect(before.body.pages).toHaveLength(1);
    expect(before.body.pages[0]).toMatchObject({
      followers: 1,
      isFollowing: false,
    });
    expect(before.body.pages[0].latestNotice).toBeTruthy();
    const pageId = before.body.pages[0].id;

    const follow = await request(app)
      .post(`/api/pages/${pageId}/follow`)
      .set('Authorization', `Bearer ${tokenTwo}`)
      .send({});
    expect(follow.status).toBe(201);
    expect(follow.body.watch.pageId).toBe(pageId);

    const items = await request(app).get('/api/items').set('Authorization', `Bearer ${tokenTwo}`);
    expect(items.body.items).toHaveLength(3);

    const after = await request(app).get('/api/pages').set('Authorization', `Bearer ${tokenTwo}`);
    expect(after.body.pages[0]).toMatchObject({ followers: 2, isFollowing: true });

    const again = await request(app)
      .post(`/api/pages/${pageId}/follow`)
      .set('Authorization', `Bearer ${tokenTwo}`)
      .send({});
    expect(again.status).toBe(409);
  });
});
