import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createEventHub, publishEvents, type EventHub } from '../src/services/events';
import { createFetcher } from '../src/services/safeFetch';
import {
  TEST_DATABASE_URL,
  createFakeMailer,
  resetDb,
  setupDb,
  testConfig,
} from './helpers';

let pool: Pool;
let hub: EventHub;
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  pool = await setupDb();
  const config = testConfig();
  hub = createEventHub(pool, TEST_DATABASE_URL);
  await hub.start();
  const app = createApp({
    db: pool,
    config,
    mailer: createFakeMailer(),
    fetcher: createFetcher(config),
    hub,
  });
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await hub.stop();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pool.end();
});

beforeEach(async () => {
  await resetDb(pool);
});

async function readUntil(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  text: string,
  pattern: string,
): Promise<string> {
  const decoder = new TextDecoder();
  const deadline = Date.now() + 4000;
  while (!text.includes(pattern)) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${pattern}`);
    const next = await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Timed out waiting for ${pattern}`)), 4000),
      ),
    ]);
    if (next.done) break;
    text += decoder.decode(next.value, { stream: true });
  }
  return text;
}

describe('live updates', () => {
  it('pushes a notice event to the logged in student', async () => {
    const app = server;
    const registered = await request(app).post('/api/auth/register').send({
      name: 'Stream Student',
      email: 'stream@college.test',
      password: 'strongpass1',
    });
    const token = registered.body.token as string;
    const userId = registered.body.user.id as number;

    const controller = new AbortController();
    const response = await fetch(`${baseUrl}/api/stream?token=${encodeURIComponent(token)}`, {
      signal: controller.signal,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');

    const reader = response.body!.getReader();
    let text = await readUntil(reader, '', 'event: ready');
    expect(text).toContain('event: ready');

    await publishEvents(pool, [{ type: 'notice', userId, title: 'Live scholarship notice' }]);
    text = await readUntil(reader, text, 'event: notice');
    expect(text).toContain('Live scholarship notice');

    controller.abort();
    await reader.cancel().catch(() => undefined);
  });

  it('refuses a stream request without a valid token', async () => {
    const response = await fetch(`${baseUrl}/api/stream?token=bad`);
    expect(response.status).toBe(401);
  });
});
