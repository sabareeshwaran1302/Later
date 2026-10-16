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

export class EventHub {
  private subscribers = new Map<number, Set<Response>>();
  private client: Client | null = null;
  private stopped = false;
  private reconnectTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly pool: Pool,
    private readonly databaseUrl: string,
  ) {}

  async start(): Promise<void> {
    await this.connect();
  }

  private async connect(): Promise<void> {
    if (this.stopped) return;
    const needsSsl = /sslmode=require/i.test(this.databaseUrl);
    const client = new Client({
      connectionString: this.databaseUrl,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    });
    this.client = client;

    client.on('notification', (message) => {
      if (message.channel !== 'later_events' || !message.payload) return;
      let event: LiveEvent;
      try {
        event = JSON.parse(message.payload) as LiveEvent;
      } catch {
        return;
      }
      this.broadcast(event);
    });

    const scheduleReconnect = () => {
      if (this.stopped || this.reconnectTimer) return;
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.connect().catch(() => scheduleReconnect());
      }, 2000);
    };

    client.on('error', () => {
      scheduleReconnect();
    });
    client.on('end', () => {
      if (this.client === client) this.client = null;
      scheduleReconnect();
    });

    try {
      await client.connect();
      await client.query('LISTEN later_events');
    } catch (error) {
      await client.end().catch(() => undefined);
      if (this.client === client) this.client = null;
      throw error;
    }
  }

  private broadcast(event: LiveEvent): void {
    const listeners = this.subscribers.get(Number(event.userId));
    if (!listeners || listeners.size === 0) return;
    const frame = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
    for (const response of listeners) {
      try {
        response.write(frame);
      } catch {
        listeners.delete(response);
      }
    }
  }

  subscribe(userId: number, response: Response): () => void {
    let listeners = this.subscribers.get(userId);
    if (!listeners) {
      listeners = new Set();
      this.subscribers.set(userId, listeners);
    }
    listeners.add(response);

    response.write('event: ready\ndata: {"ok":true}\n\n');
    const heartbeat = setInterval(() => {
      try {
        response.write(': ping\n\n');
      } catch {
        // The close handler removes the client.
      }
    }, 20_000);

    let closed = false;
    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      const current = this.subscribers.get(userId);
      if (current) {
        current.delete(response);
        if (current.size === 0) this.subscribers.delete(userId);
      }
    };

    response.on('close', cleanup);
    response.on('error', cleanup);
    return cleanup;
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    for (const listeners of this.subscribers.values()) {
      for (const response of listeners) {
        try {
          response.end();
        } catch {
          // Ignore clients that already closed.
        }
      }
    }
    this.subscribers.clear();
    if (this.client) {
      await this.client.end().catch(() => undefined);
      this.client = null;
    }
  }
}

export function createEventHub(pool: Pool, databaseUrl: string): EventHub {
  return new EventHub(pool, databaseUrl);
}
