import request from 'supertest';
import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createFetcher } from '../src/services/safeFetch';
import { createFakeMailer, resetDb, setupDb, testConfig } from './helpers';

let pool: Pool;

function makeApp() {
  const config = testConfig();
  const mailer = createFakeMailer();
  const app = createApp({ db: pool, config, mailer, fetcher: createFetcher(config) });
  return { app, mailer };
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

describe('auth and settings', () => {
  it('registers a user, returns a token and keeps the email lower case', async () => {
    const { app } = makeApp();
    const response = await request(app).post('/api/auth/register').send({
      name: 'Asha Kumar',
      email: 'Asha@College.test',
      password: 'strongpass1',
    });

    expect(response.status).toBe(201);
    expect(response.body.token).toBeTruthy();
    expect(response.body.user).toMatchObject({
      name: 'Asha Kumar',
      email: 'asha@college.test',
      emailAlerts: true,
    });

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${response.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('asha@college.test');
  });

  it('does not allow the same email twice', async () => {
    const { app } = makeApp();
    await request(app).post('/api/auth/register').send({
      name: 'Asha',
      email: 'asha@college.test',
      password: 'strongpass1',
    });
    const again = await request(app).post('/api/auth/register').send({
      name: 'Another Asha',
      email: 'ASHA@college.test',
      password: 'strongpass2',
    });
    expect(again.status).toBe(409);
    expect(again.body.error).toMatch(/already exists/i);
  });

  it('rejects a short password with a clear message', async () => {
    const { app } = makeApp();
    const response = await request(app).post('/api/auth/register').send({
      name: 'Asha',
      email: 'asha@college.test',
      password: 'short',
    });
    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/8 characters/i);
  });

  it('logs in with the right password and refuses the wrong one', async () => {
    const { app } = makeApp();
    await request(app).post('/api/auth/register').send({
      name: 'Asha',
      email: 'asha@college.test',
      password: 'strongpass1',
    });

    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: 'asha@college.test', password: 'wrongpass1' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error).toMatch(/wrong/i);

    const right = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ASHA@college.test', password: 'strongpass1' });
    expect(right.status).toBe(200);
    expect(right.body.token).toBeTruthy();
  });

  it('needs a token for private routes', async () => {
    const { app } = makeApp();
    const response = await request(app).get('/api/watches');
    expect(response.status).toBe(401);
    const badToken = await request(app).get('/api/items').set('Authorization', 'Bearer broken');
    expect(badToken.status).toBe(401);
  });

  it('reads and updates the email preference', async () => {
    const { app } = makeApp();
    const registered = await request(app).post('/api/auth/register').send({
      name: 'Asha',
      email: 'asha@college.test',
      password: 'strongpass1',
    });
    const token = registered.body.token;

    const before = await request(app).get('/api/settings').set('Authorization', `Bearer ${token}`);
    expect(before.status).toBe(200);
    expect(before.body.emailAlerts).toBe(true);

    const update = await request(app)
      .patch('/api/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ emailAlerts: false });
    expect(update.status).toBe(200);
    expect(update.body.emailAlerts).toBe(false);

    const after = await request(app).get('/api/settings').set('Authorization', `Bearer ${token}`);
    expect(after.body.emailAlerts).toBe(false);
  });
});
