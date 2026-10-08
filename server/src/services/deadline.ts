const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const MONTH_PATTERN =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

const KEYWORD_PATTERN =
  /(last\s+date|last\s+day|deadline|apply\s+(?:by|before|on)|apply\s+online\s+(?:by|before|on)|closing\s+date|closes?(?:\s+on)?|last\s+date\s+to\s+apply|due\s+date|submit\s+(?:by|before)|register\s+(?:by|before)|applications?\s+close|registration\s+closes?|last\s+date\s+for\s+registration|valid\s+(?:up\s+)?to|before)/i;

const DATE_PATTERNS: RegExp[] = [
  /\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/g,
  new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_PATTERN})\\.?,?\\s+(\\d{4})\\b`, 'gi'),
  new RegExp(`\\b(${MONTH_PATTERN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'gi'),
  /\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/g,
];

interface RawMatch {
  index: number;
  length: number;
  iso: string;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function buildIso(year: number, month: number, day: number): string | null {
  if (year < 2000 || year > 2100) return null;
  if (month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > daysInMonth) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

function monthNumber(token: string): number {
  return MONTHS[token.slice(0, 3).toLowerCase()] ?? 0;
}

function expandYear(value: number): number {
  return value < 100 ? 2000 + value : value;
}
