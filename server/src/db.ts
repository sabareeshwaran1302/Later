import { Client, Pool, type ClientConfig } from 'pg';

export function pgConnectionConfig(databaseUrl: string): ClientConfig {
  const needsSsl = /sslmode=require/i.test(databaseUrl);
  if (!needsSsl) return { connectionString: databaseUrl };

  // pg 8.23 treats sslmode=require as verify-full. Poolers such as Supabase use
  // a certificate chain that needs uselibpqcompat to keep libpq's require mode.
  const url = new URL(databaseUrl);
  url.searchParams.set('uselibpqcompat', 'true');
  return {
    connectionString: url.toString(),
    ssl: { rejectUnauthorized: false },
  };
}

export function createPool(databaseUrl: string): Pool {
  return new Pool({
    ...pgConnectionConfig(databaseUrl),
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
}

export function createClient(databaseUrl: string): Client {
  return new Client(pgConnectionConfig(databaseUrl));
}
