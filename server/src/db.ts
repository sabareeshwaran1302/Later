import { Pool } from 'pg';

export function createPool(databaseUrl: string): Pool {
  const needsSsl = /sslmode=require/i.test(databaseUrl);
  return new Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  });
}
