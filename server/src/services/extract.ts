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

/**
 * Reads the links inside one chosen section. Each link is one notice.
 */
export function extractNotices(html: string, selector: string, pageUrl: string): NoticeDraft[] {
  const $ = cheerio.load(html);
  const sections = $(selector);
  if (sections.length === 0) {
    throw new Error('The selected section was not found on the page.');
  }

  const notices: NoticeDraft[] = [];
  const seen = new Set<string>();

  sections.find('a[href]').each((_, element) => {
    if (notices.length >= 300) return;
    const anchor = $(element);
    const title =
      cleanText(anchor.text()) || cleanText(anchor.attr('title')) || cleanText(anchor.attr('aria-label'));
    if (title.length < 2) return;

    const link = normalizeNoticeLink(anchor.attr('href'), pageUrl);
    if (!link) return;

    const container = anchor.closest('li, tr, article');
    const around = (container.length ? container : anchor.parent()).text();
    const deadlineHint = detectDeadline(title, cleanText(around));
    const fingerprint = fingerprintNotice(title, link);

    if (seen.has(fingerprint)) return;
    seen.add(fingerprint);
    notices.push({ title, link, fingerprint, deadlineHint });
  });

  return notices;
}

function escapeAttr(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function cssPath(node: any): string {
  const parts: string[] = [];
  let current: any = node;

  while (current && current.type === 'tag') {
    const tag = current.tagName.toLowerCase();
    if (tag === 'html') break;
    const id = current.attribs?.id;
    if (id) {
      parts.unshift(`[id="${escapeAttr(id)}"]`);
      break;
    }
    const parent = current.parent as any;
    if (!parent || !parent.children) {
      parts.unshift(tag);
      break;
    }
    const siblings = parent.children.filter(
      (child: any) => child.type === 'tag' && child.tagName === current.tagName,
    );
    const index = siblings.indexOf(current) + 1;
    parts.unshift(`${tag}:nth-of-type(${index})`);
    if (tag === 'body') break;
    current = parent;
  }

  return parts.join(' > ');
}

function candidateHint(node: any): number {
  const tag = node.tagName.toLowerCase();
  let score = 0;
  if (tag === 'ul' || tag === 'ol') score += 6;
  if (tag === 'table' || tag === 'tbody') score += 4;
  const label = `${node.attribs?.id || ''} ${node.attribs?.class || ''}`;
  if (/notice|update|news|event|job|result|list|announce|opportun|circular|tender/i.test(label)) score += 5;
  return score;
}

/**
 * Looks for groups of links that can be watched as a list of notices.
 * Candidate selectors are checked to match exactly one element.
 */
export function findCandidateSections(html: string, pageUrl: string): PreviewResult {
  const $ = cheerio.load(html);
  const title = cleanText($('title').first().text());
  const candidates: Array<SectionCandidate & { signature: string; score: number }> = [];
  const seenSelectors = new Set<string>();

  $('ul, ol, table, tbody, div, section, main').each((_, element) => {
    const node = element as any;
    const tag = node.tagName.toLowerCase();
    const links = $(element).find('a[href]');
    if (links.length === 0) return;

    if (tag === 'div' || tag === 'section' || tag === 'main') {
      if (links.length < 2) return;
      const withLinks = $(element)
        .children()
        .toArray()
        .filter((child) => $(child).find('a[href]').length > 0).length;
      if (withLinks < 2) return;
    }
    if (links.length > 200) return;

    const samples: string[] = [];
    const normalizedLinks: string[] = [];

    links.each((__, linkEl) => {
      const anchor = $(linkEl);
      const text = cleanText(anchor.text()) || cleanText(anchor.attr('title'));
      const link = normalizeNoticeLink(anchor.attr('href'), pageUrl);
      if (link) normalizedLinks.push(link);
      if (text && samples.length < 4 && !samples.includes(text)) samples.push(text);
    });

    if (normalizedLinks.length === 0 || samples.length === 0) return;

    let selector = cssPath(node);
    const id = node.attribs?.id;
    if (id) {
      const idSelector = `[id="${escapeAttr(id)}"]`;
      if ($(idSelector).length === 1) selector = idSelector;
    }
    if (!selector || seenSelectors.has(selector)) return;
    if ($(selector).length !== 1) return;

    const signature = normalizedLinks.slice(0, 12).join('|');
    const score = candidateHint(node) + Math.min(normalizedLinks.length, 12);
    const existing = candidates.find((item) => item.signature === signature);
    if (existing) {
      if (score > existing.score) {
        existing.selector = selector;
        existing.count = normalizedLinks.length;
        existing.samples = samples;
        existing.score = score;
        seenSelectors.add(selector);
      }
      return;
    }

    seenSelectors.add(selector);
    candidates.push({ selector, count: normalizedLinks.length, samples, signature, score });
  });

  candidates.sort((a, b) => b.score - a.score || a.count - b.count);

  return {
    title,
    candidates: candidates
      .slice(0, 6)
      .map(({ selector, count, samples }) => ({ selector, count, samples })),
  };
}
