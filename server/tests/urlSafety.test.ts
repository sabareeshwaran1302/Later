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

  it('allows public addresses', () => {
    for (const address of ['8.8.8.8', '1.1.1.1', '93.184.216.34', '2606:4700:4700::1111']) {
      expect(isPrivateAddress(address), address).toBe(false);
    }
  });
});

describe('validateUrl', () => {
  it('accepts a public http or https page', async () => {
    const url = await validateUrl('https://college.test/notices', {
      allowPrivate: false,
      lookup: publicLookup,
    });
    expect(url.hostname).toBe('college.test');
  });

  it('rejects other protocols and links with credentials', async () => {
    await expect(validateUrl('ftp://college.test/file', { allowPrivate: false })).rejects.toThrow(
      /http and https/i,
    );
    await expect(
      validateUrl('https://user:pass@college.test/', { allowPrivate: false, lookup: publicLookup }),
    ).rejects.toThrow(/username and password/i);
    await expect(validateUrl('not a url', { allowPrivate: false })).rejects.toThrow(/full page/i);
  });

  it('rejects localhost and private addresses', async () => {
    for (const url of [
      'http://localhost:4000/notices',
      'http://127.0.0.1/notices',
      'http://10.0.0.8/',
      'http://[::1]/',
      'http://169.254.169.254/latest/meta-data',
      'http://intranet.local/',
    ]) {
      await expect(validateUrl(url, { allowPrivate: false }), url).rejects.toThrow(/not public/i);
    }
  });

  it('rejects a public name that points to a private address', async () => {
    const privateLookup: LookupFn = async () => [
      { address: '93.184.216.34', family: 4 },
      { address: '10.1.2.3', family: 4 },
    ];
    await expect(
      validateUrl('http://rebind.test/', { allowPrivate: false, lookup: privateLookup }),
    ).rejects.toThrow(/not public/i);
  });

  it('rejects a private redirect', async () => {
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith('/robots.txt')) {
        return new Response('User-agent: *\nAllow: /', {
          status: 200,
          headers: { 'content-type': 'text/plain' },
        });
      }
      return new Response(null, {
        status: 302,
        headers: { location: 'http://127.0.0.1/internal' },
      });
    }) as typeof fetch;

    await expect(
      safeFetchHtml('http://public.test/page', {
        ...baseSettings,
        lookup: publicLookup,
        fetchImpl,
      }),
    ).rejects.toThrow(/not public/i);
  });
});

describe('robots.txt rules', () => {
  it('obeys a wildcard disallow', () => {
    const robots = 'User-agent: *\nDisallow: /private/';
    expect(isAllowedByRobots(robots, 'LaterBot', '/private/notice')).toBe(false);
    expect(isAllowedByRobots(robots, 'LaterBot', '/notices')).toBe(true);
  });

  it('uses the longest matching rule and lets Allow win a tie', () => {
    const robots = 'User-agent: *\nDisallow: /notices\nAllow: /notices/public';
    expect(isAllowedByRobots(robots, 'LaterBot', '/notices')).toBe(false);
    expect(isAllowedByRobots(robots, 'LaterBot', '/notices/public/1')).toBe(true);
    expect(isAllowedByRobots('User-agent: *\nDisallow: /a\nAllow: /a', 'LaterBot', '/a')).toBe(true);
  });

  it('prefers a group written for LaterBot', () => {
    const robots = 'User-agent: *\nDisallow:\n\nUser-agent: LaterBot\nDisallow: /admin';
    expect(isAllowedByRobots(robots, 'LaterBot/1.0', '/admin/page')).toBe(false);
    expect(isAllowedByRobots(robots, 'LaterBot/1.0', '/notices')).toBe(true);
  });

  it('supports wildcard and end anchor patterns', () => {
    const robots = 'User-agent: *\nDisallow: /*.pdf$';
    expect(isAllowedByRobots(robots, 'LaterBot', '/files/notice.pdf')).toBe(false);
    expect(isAllowedByRobots(robots, 'LaterBot', '/files/notice.pdf.html')).toBe(true);
  });

  it('allows everything when robots.txt is empty', () => {
    expect(isAllowedByRobots('', 'LaterBot', '/anything')).toBe(true);
  });
});
