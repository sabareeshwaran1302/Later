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

function collectMatches(text: string): RawMatch[] {
  const matches: RawMatch[] = [];

  for (const pattern of DATE_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      let iso: string | null = null;

      if (pattern === DATE_PATTERNS[0]) {
        iso = buildIso(Number(match[1]), Number(match[2]), Number(match[3]));
      } else if (pattern === DATE_PATTERNS[1]) {
        iso = buildIso(Number(match[3]), monthNumber(match[2]), Number(match[1]));
      } else if (pattern === DATE_PATTERNS[2]) {
        iso = buildIso(Number(match[3]), monthNumber(match[1]), Number(match[2]));
      } else {
        const first = Number(match[1]);
        const second = Number(match[2]);
        const year = expandYear(Number(match[3]));
        // Indian notice boards usually write DD/MM/YYYY. Swap only when the
        // second number cannot be a month.
        let day = first;
        let month = second;
        if (second > 12 && first <= 12) {
          day = second;
          month = first;
        }
        iso = buildIso(year, month, day);
      }

      if (iso) {
        matches.push({ index: match.index, length: match[0].length, iso });
      }
    }
  }

  return matches.sort((a, b) => a.index - b.index);
}

/**
 * Finds a date that sits near deadline wording. Returns YYYY-MM-DD.
 * The result is only a suggestion. The user confirms it in the app.
 */
export function detectDeadline(...texts: Array<string | null | undefined>): string | null {
  for (const raw of texts) {
    if (!raw) continue;
    const text = raw.replace(/\s+/g, ' ').trim();
    if (!text) continue;

    for (const match of collectMatches(text)) {
      const from = Math.max(0, match.index - 70);
      const to = Math.min(text.length, match.index + match.length + 70);
      const window = text.slice(from, to);
      if (KEYWORD_PATTERN.test(window)) {
        return match.iso;
      }
    }
  }
  return null;
}
