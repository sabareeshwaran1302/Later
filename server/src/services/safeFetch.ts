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
