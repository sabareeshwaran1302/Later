import { describe, expect, it } from 'vitest';
import {
  isAllowedByRobots,
  isPrivateAddress,
  safeFetchHtml,
  validateUrl,
  type LookupFn,
} from '../src/services/safeFetch';

const publicLookup: LookupFn = async () => [{ address: '93.184.216.34', family: 4 }];

const baseSettings = {
  timeoutMs: 2000,
  maxBytes: 100_000,
  userAgent: 'LaterBot/1.0 (+http://localhost:5173)',
  allowPrivate: false,
};

describe('isPrivateAddress', () => {
  it('blocks loopback, private and link local addresses', () => {
    for (const address of [
      '127.0.0.1',
      '10.0.0.5',
      '172.16.4.9',
      '192.168.1.20',
      '169.254.169.254',
      '0.0.0.0',
      '::1',
      'fe80::1',
      'fd00::1',
      '::ffff:127.0.0.1',
    ]) {
      expect(isPrivateAddress(address), address).toBe(true);
    }
  });
});
