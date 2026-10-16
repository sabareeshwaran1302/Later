import type { Pool } from 'pg';
import type { AppConfig } from '../config';
import type { Mailer } from './mailer';

export interface MailerDeps {
  db: Pool;
  config: AppConfig;
  mailer: Mailer;
}

interface PendingAlert {
  id: number;
  type: 'new' | 'reminder_7' | 'reminder_1';
  attempts: number;
  email: string;
  name: string;
  title: string;
  link: string;
  deadline_hint: string | null;
  deadline: string | null;
  page_title: string | null;
  page_url: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return value;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
