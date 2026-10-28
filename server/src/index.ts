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

  const app = createApp(deps);
  const server = app.listen(config.port, config.host, () => {
    console.log(`Later is listening on http://${config.host}:${config.port}`);
  });

  let worker: WorkerLoop | null = null;
  if (config.runWorker) {
    worker = startWorkerLoop(deps);
    console.log('Background checks are running in this process.');
  } else {
    console.log('Background checks are off. Start the worker with: npm run dev:worker');
  }

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    worker?.stop();
    await hub.stop();
    server.close(async () => {
      await pool.end().catch(() => undefined);
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('Could not start the server:', (error as Error).message);
  process.exit(1);
});
