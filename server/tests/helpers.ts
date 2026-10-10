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
