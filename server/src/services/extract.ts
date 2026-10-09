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
