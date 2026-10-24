import cron from 'node-cron';
import { deliverPendingAlerts } from './alerts';
import { checkPage, type CheckResult, type MonitorDeps } from './monitor';
import { runReminders } from './reminders';

/**
 * Picks pages whose next check time has passed and checks them one by one.
 */
export async function runSchedulerOnce(
  deps: MonitorDeps,
  limit = 10,
): Promise<Array<{ pageId: number } & CheckResult>> {
  const due = await deps.db.query<{ id: number }>(
    `SELECT p.id
     FROM pages p
     WHERE p.status = 'active'
       AND p.next_check_at <= now()
       AND (p.locked_until IS NULL OR p.locked_until < now())
       AND EXISTS (SELECT 1 FROM watches w WHERE w.page_id = p.id AND w.paused = false)
     ORDER BY p.next_check_at
     LIMIT $1`,
    [limit],
  );

  const results: Array<{ pageId: number } & CheckResult> = [];
  for (const row of due.rows) {
    const result = await checkPage(row.id, deps);
    results.push({ pageId: row.id, ...result });
  }
  return results;
}

export interface WorkerLoop {
  stop(): void;
  tick(): Promise<void>;
}

/**
 * Runs the scheduler, reminder sweep and email retries every minute.
 * A simple guard stops two ticks from overlapping on a slow network.
 */
export function startWorkerLoop(deps: MonitorDeps, log: (message: string) => void = console.log): WorkerLoop {
  let busy = false;

  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const checked = await runSchedulerOnce(deps);
      const reminders = await runReminders(deps);
      await deliverPendingAlerts(deps);
      if (checked.length || reminders) {
        const ok = checked.filter((item) => item.result === 'ok').length;
        log(`[worker] checked ${checked.length} page(s), ${ok} ok, ${reminders} reminder(s)`);
      }
    } catch (error) {
      log(`[worker] tick failed: ${(error as Error).message}`);
    } finally {
      busy = false;
    }
  };

  const task = cron.schedule('* * * * *', () => {
    void tick();
  });

  void tick();

  return {
    stop() {
      task.stop();
    },
    tick,
  };
}
