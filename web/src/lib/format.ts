const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const SHORT_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

export function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return DATE_FORMAT.format(parseDateOnly(value));
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : DATE_FORMAT.format(date);
}

export function toInputDate(value: string | null | undefined): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function daysUntil(value: string): number {
  const target = parseDateOnly(value);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export function deadlineLabel(value: string): string {
  const days = daysUntil(value);
  if (days === 0) return 'closes today';
  if (days === 1) return 'closes tomorrow';
  if (days > 1) return `${days} days left`;
  if (days === -1) return 'closed yesterday';
  return `closed ${Math.abs(days)} days ago`;
}

export function timeAgo(value: string | null | undefined): string {
  if (!value) return 'never';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'never';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  return DATE_FORMAT.format(date);
}

export function shortDateTime(value: string | null | undefined): string {
  if (!value) return 'not checked yet';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'not checked yet';
  return `${SHORT_FORMAT.format(date)}, ${date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export function friendlyUrl(value: string): string {
  try {
    const url = new URL(value);
    return `${url.hostname}${url.pathname === '/' ? '' : url.pathname}`;
  } catch {
    return value;
  }
}

export function formatFrequency(minutes: number): string {
  if (minutes === 60) return 'Every hour';
  if (minutes === 1440) return 'Once a day';
  if (minutes === 720) return 'Every 12 hours';
  if (minutes === 180) return 'Every 3 hours';
  if (minutes < 60) return `Every ${minutes} min`;
  const hours = minutes / 60;
  return `Every ${hours} hours`;
}

export function todayInputDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}
