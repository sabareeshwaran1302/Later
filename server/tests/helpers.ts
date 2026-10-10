import http from 'node:http';
import { Pool } from 'pg';
import type { AppConfig } from '../src/config';
import { runMigrations } from '../src/migrate';
import type { Mailer, MailMessage } from '../src/services/mailer';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://postgres@127.0.0.1:5432/later_test';

export function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    env: 'test',
    port: 0,
    host: '127.0.0.1',
    databaseUrl: TEST_DATABASE_URL,
    jwtSecret: 'test-secret',
    appUrl: 'http://localhost:5173',
    allowPrivateHosts: true,
    rateLimitEnabled: false,
    fetchTimeoutMs: 3000,
    maxPageBytes: 1024 * 1024,
    userAgent: 'LaterBot/1.0 (+http://localhost:5173)',
    emailTransport: 'json',
    smtp: null,
    runWorker: false,
    ...overrides,
  };
}

export async function setupDb(): Promise<Pool> {
  const pool = new Pool({ connectionString: TEST_DATABASE_URL });
  await runMigrations(pool);
  return pool;
}

export async function resetDb(pool: Pool): Promise<void> {
  await pool.query(
    'TRUNCATE users, pages, watches, items, user_items, alerts, checks RESTART IDENTITY CASCADE',
  );
}

export interface FakeMailer extends Mailer {
  messages: MailMessage[];
  failNext: number;
}

export function createFakeMailer(): FakeMailer {
  const mailer: FakeMailer = {
    messages: [],
    failNext: 0,
    async sendMail(message) {
      if (mailer.failNext > 0) {
        mailer.failNext -= 1;
        throw new Error('SMTP unavailable');
      }
      mailer.messages.push(message);
    },
  };
  return mailer;
}

export async function createUser(
  pool: Pool,
  email: string,
  name = 'Test Student',
): Promise<{ id: number; email: string; name: string }> {
  const result = await pool.query<{ id: number; email: string; name: string }>(
    "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, 'not-used-in-tests') RETURNING id, email, name",
    [name, email],
  );
  return result.rows[0];
}

export interface NoticeInput {
  title: string;
  href: string;
  extra?: string;
}

export function noticeHtml(
  notices: NoticeInput[],
  options: { counter?: number; title?: string; extraOutside?: string } = {},
): string {
  const items = notices
    .map(
      (notice) =>
        `<li><a href="${notice.href}">${notice.title}</a>${
          notice.extra ? `<small>${notice.extra}</small>` : ''
        }</li>`,
    )
    .join('\n');

  return `<!doctype html>
<html>
  <head><title>${options.title || 'Test College Notices'}</title></head>
  <body>
    <header><span id="counter">Visitors: ${options.counter ?? 100}</span></header>
    <main>
      <h1>Notices</h1>
      <ul id="notices">${items}</ul>
      <div id="links"><a href="/about">About the college</a></div>
    </main>
    ${options.extraOutside || ''}
  </body>
</html>`;
}

export const BASE_NOTICES: NoticeInput[] = [
  {
    title: 'National Scholarship 2026',
    href: 'https://college.test/notices/scholarship?utm_source=mail',
    extra: 'Last date: 15/01/2027',
  },
  {
    title: 'Campus internship drive',
    href: 'https://college.test/notices/internship',
    extra: 'Apply by 20 Jan 2027',
  },
  {
    title: 'Lab allocation for second year',
    href: 'https://college.test/notices/lab',
    extra: 'Last date: 05/01/2027',
  },
];

export interface TestNoticeServer {
  url: string;
  setHtml: (html: string) => void;
  close: () => Promise<void>;
}

export async function startNoticeServer(initialHtml: string): Promise<TestNoticeServer> {
  let html = initialHtml;
  const server = http.createServer((req, res) => {
    if (req.url === '/robots.txt') {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
      return;
    }
    if (req.url?.startsWith('/notices')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start');
  const url = `http://127.0.0.1:${address.port}/notices.html`;

  return {
    url,
    setHtml(next: string) {
      html = next;
    },
    close() {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
