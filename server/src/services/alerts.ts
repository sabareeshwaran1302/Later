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

function buildMessage(alert: PendingAlert, config: AppConfig): { subject: string; text: string; html: string } {
  const pageName = alert.page_title || alert.page_url;
  const dated = alert.deadline || alert.deadline_hint;
  let subject: string;
  let opening: string;

  if (alert.type === 'new') {
    subject = `New notice: ${alert.title}`;
    opening = `A new notice was added to ${pageName}.`;
  } else if (alert.type === 'reminder_7') {
    subject = `Closes in 7 days: ${alert.title}`;
    opening = `This notice closes in 7 days.`;
  } else {
    subject = `Closes tomorrow: ${alert.title}`;
    opening = `This is the last day before this notice closes.`;
  }

  const lines = [
    `${alert.name.split(' ')[0] || 'Hello'},`,
    '',
    opening,
    '',
    alert.title,
    `Page: ${pageName}`,
  ];
  if (dated) {
    lines.push(`Last date${alert.deadline ? '' : ' (suggested)'}: ${formatDate(dated)}`);
  }
  lines.push(
    '',
    `Open the notice: ${alert.link}`,
    `Open your board: ${config.appUrl}/board`,
    '',
    'You can change reminder emails in Settings.',
  );

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.5; color: #1c1a17; max-width: 560px;">
      <p>${escapeHtml(alert.name.split(' ')[0] || 'Hello')},</p>
      <p>${escapeHtml(opening)}</p>
      <p style="font-size: 17px; font-weight: 600; margin-bottom: 4px;">
        <a href="${escapeHtml(alert.link)}" style="color: #b5451b;">${escapeHtml(alert.title)}</a>
      </p>
      <p style="color: #57534e; margin-top: 0;">${escapeHtml(pageName)}</p>
      ${dated ? `<p><strong>Last date${alert.deadline ? '' : ' (suggested)'}:</strong> ${escapeHtml(formatDate(dated))}</p>` : ''}
      <p>
        <a href="${escapeHtml(alert.link)}" style="color: #b5451b;">Open notice</a>
        &nbsp;·&nbsp;
        <a href="${escapeHtml(config.appUrl)}/board" style="color: #b5451b;">Open your board</a>
      </p>
      <p style="color: #78716c; font-size: 13px;">Change reminder emails in Settings.</p>
    </div>
  `.trim();

  return { subject, text: lines.join('\n'), html };
}
