import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));

// The project keeps one .env at the repository root. server/.env also works.
dotenv.config({ path: path.resolve(here, '../../.env') });
dotenv.config({ path: path.resolve(here, '../.env') });

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}

export interface AppConfig {
  env: 'development' | 'production' | 'test';
  port: number;
  host: string;
  databaseUrl: string;
  jwtSecret: string;
  appUrl: string;
  allowPrivateHosts: boolean;
  rateLimitEnabled: boolean;
  fetchTimeoutMs: number;
  maxPageBytes: number;
  userAgent: string;
  emailTransport: 'json' | 'smtp';
  smtp: SmtpConfig | null;
  runWorker: boolean;
}

function toInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function toBool(value: string | undefined, fallback = false): boolean {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV === 'production' || env.NODE_ENV === 'test' ? env.NODE_ENV : 'development';
  const jwtSecret = env.JWT_SECRET || (nodeEnv === 'production' ? '' : 'later-dev-secret-change-me');
  if (!jwtSecret) {
    throw new Error('JWT_SECRET must be set in production');
  }

  const appUrl = (env.APP_URL || env.RENDER_EXTERNAL_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const emailFrom = env.EMAIL_FROM || 'Later <later@example.com>';
  const transport = env.EMAIL_TRANSPORT === 'smtp' ? 'smtp' : 'json';

  const smtp =
    transport === 'smtp' && env.SMTP_HOST
      ? {
          host: env.SMTP_HOST,
          port: toInt(env.SMTP_PORT, 587),
          user: env.SMTP_USER || '',
          pass: env.SMTP_PASS || '',
          from: emailFrom,
        }
      : null;

  if (transport === 'smtp' && !smtp) {
    throw new Error('EMAIL_TRANSPORT=smtp needs SMTP_HOST');
  }

  return {
    env: nodeEnv,
    port: toInt(env.PORT, 4000),
    host: env.HOST || '127.0.0.1',
    databaseUrl: env.DATABASE_URL || 'postgresql://later:later@127.0.0.1:5432/later',
    jwtSecret,
    appUrl,
    allowPrivateHosts: toBool(env.ALLOW_PRIVATE_HOSTS, false),
    rateLimitEnabled: nodeEnv !== 'test' && env.RATE_LIMIT_ENABLED !== 'false',
    fetchTimeoutMs: toInt(env.FETCH_TIMEOUT_MS, 10000),
    maxPageBytes: toInt(env.MAX_PAGE_BYTES, 2 * 1024 * 1024),
    userAgent: `LaterBot/1.0 (+${appUrl})`,
    emailTransport: transport,
    smtp,
    runWorker: toBool(env.RUN_WORKER, false),
  };
}
