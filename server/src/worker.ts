import { loadConfig } from './config';
import { createPool } from './db';
import { runMigrations } from './migrate';
import { createMailer } from './services/mailer';
import { createFetcher } from './services/safeFetch';
import { startWorkerLoop } from './services/scheduler';

async function main() {
  const config = loadConfig();
  const pool = createPool(config.databaseUrl);
  await runMigrations(pool);

  const loop = startWorkerLoop({
    db: pool,
    config,
    mailer: createMailer(config),
    fetcher: createFetcher(config),
  });
  console.log('Worker started. Due pages are checked every minute.');

  const shutdown = async () => {
    loop.stop();
    await pool.end().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('Could not start the worker:', (error as Error).message);
  process.exit(1);
});
