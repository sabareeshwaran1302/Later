import { describe, expect, it } from 'vitest';
import * as cheerio from 'cheerio';
import {
  extractNotices,
  findCandidateSections,
  fingerprintNotice,
  getPageTitle,
  normalizeNoticeLink,
} from '../src/services/extract';
import { BASE_NOTICES, noticeHtml } from './helpers';

const PAGE_URL = 'https://college.test/notices.html';

describe('normalizeNoticeLink', () => {
  it('removes tracking parameters and sorts the rest', () => {
    expect(
      normalizeNoticeLink('/notice?b=2&utm_source=mail&a=1&fbclid=xyz#top', PAGE_URL),
    ).toBe('https://college.test/notice?a=1&b=2');
  });

  it('resolves relative links and keeps normal parameters', () => {
    expect(normalizeNoticeLink('../pdfs/nsp.pdf?id=12', PAGE_URL)).toBe(
      'https://college.test/pdfs/nsp.pdf?id=12',
    );
  });

  it('skips links that are not web pages', () => {
    expect(normalizeNoticeLink('javascript:alert(1)', PAGE_URL)).toBeNull();
    expect(normalizeNoticeLink('mailto:office@college.test', PAGE_URL)).toBeNull();
    expect(normalizeNoticeLink('#top', PAGE_URL)).toBeNull();
    expect(normalizeNoticeLink('', PAGE_URL)).toBeNull();
  });
});

describe('extractNotices', () => {
  it('reads one item per link and suggests a deadline', () => {
    const html = noticeHtml(BASE_NOTICES);
    const notices = extractNotices(html, '#notices', PAGE_URL);
    expect(notices).toHaveLength(3);
    expect(notices[0].title).toBe('National Scholarship 2026');
    expect(notices[0].link).toBe('https://college.test/notices/scholarship');
    expect(notices[0].deadlineHint).toBe('2027-01-15');
    expect(notices[1].deadlineHint).toBe('2027-01-20');
    expect(notices[2].deadlineHint).toBe('2027-01-05');
  });

  it('gives the same fingerprint when only a visitor counter changes', () => {
    const first = extractNotices(noticeHtml(BASE_NOTICES, { counter: 10 }), '#notices', PAGE_URL);
    const second = extractNotices(noticeHtml(BASE_NOTICES, { counter: 9876 }), '#notices', PAGE_URL);
    expect(first.map((item) => item.fingerprint)).toEqual(second.map((item) => item.fingerprint));
  });

  it('ignores the order of notices', () => {
    const first = extractNotices(noticeHtml(BASE_NOTICES), '#notices', PAGE_URL);
    const second = extractNotices(
      noticeHtml([...BASE_NOTICES].reverse()),
      '#notices',
      PAGE_URL,
    );
    expect(new Set(first.map((item) => item.fingerprint))).toEqual(
      new Set(second.map((item) => item.fingerprint)),
    );
  });

  it('treats an edited title or link as a new notice', () => {
    const original = fingerprintNotice('Old title', 'https://college.test/a');
    expect(fingerprintNotice('New title', 'https://college.test/a')).not.toBe(original);
    expect(fingerprintNotice('Old title', 'https://college.test/b')).not.toBe(original);
  });

  it('removes duplicate links', () => {
    const html = noticeHtml([
      ...BASE_NOTICES,
      { title: 'National Scholarship 2026', href: 'https://college.test/notices/scholarship?utm_medium=web' },
    ]);
    expect(extractNotices(html, '#notices', PAGE_URL)).toHaveLength(3);
  });

  it('throws when the chosen section is not there', () => {
    expect(() => extractNotices(noticeHtml(BASE_NOTICES), '#missing', PAGE_URL)).toThrow(
      /not found/i,
    );
  });
});

describe('findCandidateSections', () => {
  it('finds the notice list first with a selector that matches one element', () => {
    const html = noticeHtml(BASE_NOTICES);
    const preview = findCandidateSections(html, PAGE_URL);
    expect(preview.title).toBe('Test College Notices');
    expect(preview.candidates.length).toBeGreaterThan(0);
    expect(preview.candidates[0].selector).toBe('[id="notices"]');
    expect(preview.candidates[0].count).toBe(3);
    expect(preview.candidates[0].samples[0]).toContain('National Scholarship');

    const $ = cheerio.load(html);
    for (const candidate of preview.candidates) {
      expect($(candidate.selector).length).toBe(1);
    }
  });

  it('returns no candidates when the page has no links', () => {
    const preview = findCandidateSections('<html><body><p>Nothing here</p></body></html>', PAGE_URL);
    expect(preview.candidates).toHaveLength(0);
  });

  it('reads the page title', () => {
    expect(getPageTitle('<html><head><title>  Notices  &amp; Events </title></head></html>')).toBe(
      'Notices & Events',
    );
  });
});
