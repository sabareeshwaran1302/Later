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
