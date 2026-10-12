import dns from 'node:dns/promises';
import net from 'node:net';
import ipaddr from 'ipaddr.js';
import type { AppConfig } from '../config';

export class FetchError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'FetchError';
    this.status = status;
  }
}

export type LookupFn = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

export interface FetchSettings {
  timeoutMs: number;
  maxBytes: number;
  userAgent: string;
  allowPrivate: boolean;
  lookup?: LookupFn;
  fetchImpl?: typeof fetch;
}

export interface FetchedHtml {
  html: string;
  finalUrl: string;
}

export type HtmlFetcher = (url: string) => Promise<FetchedHtml>;

const defaultLookup: LookupFn = async (hostname) => dns.lookup(hostname, { all: true, verbatim: true });

const BLOCKED_RANGES = new Set([
  'private',
  'loopback',
  'linkLocal',
  'uniqueLocal',
  'unspecified',
  'reserved',
  'carrierGradeNat',
  'multicast',
]);

export function isPrivateAddress(address: string): boolean {
  const clean = address.trim().replace(/^\[|\]$/g, '').split('%')[0];
  if (!ipaddr.isValid(clean)) return true;

  let parsed = ipaddr.parse(clean);
  if (parsed.kind() === 'ipv6' && (parsed as ipaddr.IPv6).isIPv4MappedAddress()) {
    parsed = (parsed as ipaddr.IPv6).toIPv4Address();
  }
  return BLOCKED_RANGES.has(parsed.range());
}

export async function validateUrl(rawUrl: string, settings: Pick<FetchSettings, 'allowPrivate' | 'lookup'>): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new FetchError('Enter a full page address starting with http:// or https://');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new FetchError('Only http and https pages can be watched.');
  }
  if (url.username || url.password) {
    throw new FetchError('Remove the username and password from the link.');
  }

  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (!host) throw new FetchError('That link has no host name.');

  if (settings.allowPrivate) return url;

  const literalType = net.isIP(host);
  if (literalType !== 0) {
    if (isPrivateAddress(host)) throw new FetchError('This address is not public.');
    return url;
  }

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new FetchError('This address is not public.');
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    const lookup = settings.lookup ?? defaultLookup;
    addresses = await lookup(host);
  } catch {
    throw new FetchError('Could not find that website. Check the link and try again.');
  }

  if (!addresses.length) {
    throw new FetchError('Could not find that website. Check the link and try again.');
  }
  if (addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new FetchError('This address is not public.');
  }

  return url;
}
