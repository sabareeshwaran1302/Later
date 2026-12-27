import { describe, expect, it } from 'vitest';
import { pgConnectionConfig } from '../src/db';

describe('pgConnectionConfig', () => {
  it('uses libpq compatibility for sslmode=require URLs', () => {
    const config = pgConnectionConfig('postgresql://user:pass@db.example.com:5432/later?sslmode=require');
    expect(config.ssl).toEqual({ rejectUnauthorized: false });
    const url = new URL(String(config.connectionString));
    expect(url.searchParams.get('sslmode')).toBe('require');
    expect(url.searchParams.get('uselibpqcompat')).toBe('true');
    expect(url.username).toBe('user');
    expect(url.password).toBe('pass');
  });

  it('leaves local URLs without SSL unchanged', () => {
    const url = 'postgresql://later:later@127.0.0.1:5432/later';
    expect(pgConnectionConfig(url)).toEqual({ connectionString: url });
  });
});
