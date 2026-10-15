import type { Response } from 'express';
import { Client, type Pool } from 'pg';

export interface LiveEvent {
  type: 'notice' | 'removed' | 'reminder' | 'watch' | 'item';
  userId: number;
  [key: string]: unknown;
}

export async function publishEvents(db: Pool, events: LiveEvent[]): Promise<void> {
  for (const event of events) {
    await db.query("SELECT pg_notify('later_events', $1)", [JSON.stringify(event)]);
  }
}

