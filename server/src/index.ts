import { createApp } from './app';
import { loadConfig } from './config';
import { createPool } from './db';
import type { AppDeps } from './deps';
import { runMigrations } from './migrate';
import { createEventHub } from './services/events';
import { createMailer } from './services/mailer';
import { createFetcher } from './services/safeFetch';
import { startWorkerLoop, type WorkerLoop } from './services/scheduler';

async function main() {
  const config = loadConfig();
  const pool = createPool(config.databaseUrl);
  await runMigrations(pool);

  const hub = createEventHub(pool, config.databaseUrl);
  await hub.start();

  const deps: AppDeps = {
    db: pool,
    config,
    mailer: createMailer(config),
    fetcher: createFetcher(config),
    hub,
  };
