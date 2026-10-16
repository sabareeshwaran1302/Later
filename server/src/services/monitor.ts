import type { Pool } from 'pg';
import type { AppConfig } from '../config';
import { extractNotices, type NoticeDraft } from './extract';
import { publishEvents, type LiveEvent } from './events';
import { matchesKeywords } from './keywords';
import { deliverPendingAlerts, type MailerDeps } from './alerts';
import { FetchError, type HtmlFetcher } from './safeFetch';

export interface MonitorDeps extends MailerDeps {
  db: Pool;
  config: AppConfig;
  fetcher: HtmlFetcher;
}

export interface CheckResult {
  result: 'ok' | 'error' | 'fault' | 'locked';
  itemsFound: number;
  added: number;
  removed: number;
  alerts: number;
  error?: string;
}

interface PageRow {
  id: number;
  url: string;
  selector: string;
  interval_minutes: number;
  fail_count: number;
}

interface FailureOptions {
  pageId: number;
  message: string;
  kind: 'error' | 'fault';
  failCount: number;
  attention: boolean;
  delayMinutes: number;
}
