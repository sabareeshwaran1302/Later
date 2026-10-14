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

function escapeRegex(value: string): string {
  return value.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

function ruleMatches(rulePath: string, targetPath: string): boolean {
  if (!rulePath) return false;
  const anchored = rulePath.endsWith('$');
  const body = anchored ? rulePath.slice(0, -1) : rulePath;
  const pattern = body
    .split('*')
    .map((part) => escapeRegex(part))
    .join('.*');
  const regex = new RegExp(`^${pattern}${anchored ? '$' : ''}`);
  return regex.test(targetPath);
}

/**
 * Picks the rules for our user agent (or the wildcard group) and uses the
 * longest matching rule. Ties go to Allow, as the robots.txt spec says.
 */
export function isAllowedByRobots(robotsTxt: string, userAgent: string, targetPath: string): boolean {
  const token = userAgent.split('/')[0].trim().toLowerCase();
  const groups: Array<{ agents: string[]; rules: Array<{ allow: boolean; path: string }> }> = [];
  let agents: string[] = [];
  let rules: Array<{ allow: boolean; path: string }> = [];
  let inRules = false;

  for (const rawLine of robotsTxt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (key === 'user-agent') {
      if (inRules) {
        groups.push({ agents, rules });
        agents = [];
        rules = [];
        inRules = false;
      }
      agents.push(value.toLowerCase());
    } else if (key === 'allow' || key === 'disallow') {
      if (agents.length === 0) continue;
      inRules = true;
      rules.push({ allow: key === 'allow', path: value });
    }
  }
  if (agents.length) groups.push({ agents, rules });

  const specific = groups.filter((group) => group.agents.some((agent) => agent !== '*' && token.includes(agent)));
  const wildcard = groups.filter((group) => group.agents.includes('*'));
  const selected = specific.length ? specific : wildcard;
  if (!selected.length) return true;

  let bestLength = -1;
  let allowed = true;
  for (const group of selected) {
    for (const rule of group.rules) {
      if (!ruleMatches(rule.path, targetPath)) continue;
      if (rule.path.length > bestLength) {
        bestLength = rule.path.length;
        allowed = rule.allow;
      } else if (rule.path.length === bestLength && rule.allow) {
        allowed = true;
      }
    }
  }
  return allowed;
}

interface TextResponse {
  text: string;
  finalUrl: string;
  status: number;
  contentType: string;
}

async function fetchText(rawUrl: string, settings: FetchSettings, expectHtml: boolean): Promise<TextResponse> {
  const fetchImpl = settings.fetchImpl ?? fetch;
  const lookup = settings.lookup ?? defaultLookup;
  let current = rawUrl;

  for (let hop = 0; hop <= 5; hop++) {
    const url = await validateUrl(current, { allowPrivate: settings.allowPrivate, lookup });
    let response: Response;
    try {
      response = await fetchImpl(url.toString(), {
        redirect: 'manual',
        signal: AbortSignal.timeout(settings.timeoutMs),
        headers: {
          'user-agent': settings.userAgent,
          accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
          'accept-language': 'en',
        },
      });
    } catch (error) {
      const name = (error as Error).name;
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new FetchError('The page took too long to respond.');
      }
      throw new FetchError('Could not open that page. It may be down right now.');
    }

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel().catch(() => undefined);
      if (!location) throw new FetchError('The page sent a broken redirect.');
      if (hop === 5) throw new FetchError('The page redirects too many times.');
      try {
        current = new URL(location, url).toString();
      } catch {
        throw new FetchError('The page sent a broken redirect.');
      }
      continue;
    }

    if (!response.ok) {
      throw new FetchError(`The page returned HTTP ${response.status}.`, response.status);
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (expectHtml && contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      await response.body?.cancel().catch(() => undefined);
      throw new FetchError('That link is not an HTML page. PDF notices are not supported yet.');
    }

    const declaredLength = Number(response.headers.get('content-length') || 0);
    if (declaredLength > settings.maxBytes) {
      await response.body?.cancel().catch(() => undefined);
      throw new FetchError('That page is too large to check.');
    }

    const reader = response.body?.getReader();
    if (!reader) {
      return { text: '', finalUrl: url.toString(), status: response.status, contentType };
    }

    const decoder = new TextDecoder('utf-8');
    let text = '';
    let total = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > settings.maxBytes) {
          await reader.cancel().catch(() => undefined);
          throw new FetchError('That page is too large to check.');
        }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    } catch (error) {
      if (error instanceof FetchError) throw error;
      throw new FetchError('The page stopped sending data.');
    }

    return { text, finalUrl: url.toString(), status: response.status, contentType };
  }

  throw new FetchError('The page redirects too many times.');
}

async function robotsAllows(url: URL, settings: FetchSettings): Promise<boolean> {
  const robotsUrl = new URL('/robots.txt', url.origin).toString();
  try {
    const response = await fetchText(robotsUrl, { ...settings, maxBytes: 100_000 }, false);
    const token = settings.userAgent.split('/')[0];
    return isAllowedByRobots(response.text, token, `${url.pathname}${url.search}`);
  } catch {
    // No robots.txt, or it could not be read. The page itself is still checked.
    return true;
  }
}

export async function safeFetchHtml(rawUrl: string, settings: FetchSettings): Promise<FetchedHtml> {
  const start = await validateUrl(rawUrl, { allowPrivate: settings.allowPrivate, lookup: settings.lookup });
  if (!(await robotsAllows(start, settings))) {
    throw new FetchError('The site does not allow automatic checks of this page (robots.txt).');
  }
  const response = await fetchText(rawUrl, settings, true);
  return { html: response.text, finalUrl: response.finalUrl };
}

export function createFetcher(config: AppConfig): HtmlFetcher {
  return (url: string) =>
    safeFetchHtml(url, {
      timeoutMs: config.fetchTimeoutMs,
      maxBytes: config.maxPageBytes,
      userAgent: config.userAgent,
      allowPrivate: config.allowPrivateHosts,
    });
}

export function fetchSettingsFromConfig(config: AppConfig): FetchSettings {
  return {
    timeoutMs: config.fetchTimeoutMs,
    maxBytes: config.maxPageBytes,
    userAgent: config.userAgent,
    allowPrivate: config.allowPrivateHosts,
  };
}
