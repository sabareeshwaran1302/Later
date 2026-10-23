import type { Pool } from 'pg';
import type { AppConfig } from './config';
import type { EventHub } from './services/events';
import type { Mailer } from './services/mailer';
import type { HtmlFetcher } from './services/safeFetch';

export interface AppDeps {
  db: Pool;
  config: AppConfig;
  mailer: Mailer;
  fetcher: HtmlFetcher;
  hub?: EventHub | null;
}
