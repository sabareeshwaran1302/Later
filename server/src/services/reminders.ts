import type { MonitorDeps } from './monitor';
import { deliverPendingAlerts } from './alerts';
import { publishEvents, type LiveEvent } from './events';

interface DueReminder {
  user_id: number;
  item_id: number;
  deadline: string;
  title: string;
  link: string;
  page_id: number;
  page_title: string | null;
  page_url: string;
  days_left: number;
}

/**
 * Creates reminder alerts 7 days and 1 day before a confirmed deadline.
 * The unique key on alerts stops the same reminder from being created twice.
 */
export async function runReminders(deps: MonitorDeps): Promise<number> {
  const due = await deps.db.query<DueReminder>(
    `SELECT ui.user_id, ui.item_id, ui.deadline::text AS deadline,
            i.title, i.link, i.page_id, p.title AS page_title, p.url AS page_url,
            (ui.deadline - CURRENT_DATE) AS days_left
     FROM user_items ui
     JOIN items i ON i.id = ui.item_id
     JOIN pages p ON p.id = i.page_id
     WHERE ui.deadline IN (CURRENT_DATE + 7, CURRENT_DATE + 1)
       AND ui.state IN ('new', 'saved')
       AND i.removed_at IS NULL
     ORDER BY ui.deadline`,
  );

  const events: LiveEvent[] = [];
  const createdIds: number[] = [];

  for (const row of due.rows) {
    const type = row.days_left === 7 ? 'reminder_7' : 'reminder_1';
    const inserted = await deps.db.query<{ id: number }>(
      `INSERT INTO alerts (user_id, item_id, type)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, item_id, type) DO NOTHING
       RETURNING id`,
      [row.user_id, row.item_id, type],
    );
    if (!inserted.rowCount) continue;

    createdIds.push(inserted.rows[0].id);
    events.push({
      type: 'reminder',
      userId: row.user_id,
      itemId: row.item_id,
      title: row.title,
      daysLeft: row.days_left,
      deadline: row.deadline,
      pageId: row.page_id,
    });
  }

  if (events.length) {
    await publishEvents(deps.db, events);
  }
  if (createdIds.length) {
    await deliverPendingAlerts(deps, createdIds);
  }
  return createdIds.length;
}
