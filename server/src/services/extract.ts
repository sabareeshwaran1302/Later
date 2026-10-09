import { createHash } from 'node:crypto';
import * as cheerio from 'cheerio';
import { detectDeadline } from './deadline';

const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'yclid',
  'igshid',
  'mc_cid',
  'mc_eid',
  '_hsenc',
  '_hsmi',
]);

export interface NoticeDraft {
  title: string;
  link: string;
  fingerprint: string;
  deadlineHint: string | null;
}

export interface SectionCandidate {
  selector: string;
  count: number;
  samples: string[];
}

export interface PreviewResult {
  title: string;
  candidates: SectionCandidate[];
}

export function cleanText(value: string | undefined | null): string {
  return (value || '').replace(/\s+/g, ' ').trim();
}

/**
 * Resolves a link, removes tracking parameters and sorts the rest so that
 * the same notice always produces the same URL.
 */
export function normalizeNoticeLink(raw: string | undefined, baseUrl: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('#') || /^(javascript|mailto|tel|data):/i.test(trimmed)) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(trimmed, baseUrl);
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  url.hash = '';
  const kept: Array<[string, string]> = [];
  for (const [key, value] of url.searchParams.entries()) {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) continue;
    kept.push([key, value]);
  }
  kept.sort(([a], [b]) => a.localeCompare(b));

  url.search = '';
  for (const [key, value] of kept) {
    url.searchParams.append(key, value);
  }

  return url.toString();
}

export function fingerprintNotice(title: string, link: string): string {
  return createHash('sha256').update(`${title}\n${link}`).digest('hex');
}

export function getPageTitle(html: string): string {
  const $ = cheerio.load(html);
  return cleanText($('title').first().text());
}
