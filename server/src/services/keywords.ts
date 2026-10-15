export function parseKeywords(raw: string | null | undefined): string[] {
  return (raw || '')
    .split(',')
    .map((word) => word.trim().toLowerCase())
    .filter(Boolean);
}

export function matchesKeywords(keywords: string | null | undefined, title: string, link: string): boolean {
  const list = parseKeywords(keywords);
  if (list.length === 0) return true;
  const haystack = `${title} ${link}`.toLowerCase();
  return list.some((word) => haystack.includes(word));
}

export function cleanKeywordInput(raw: string | null | undefined): string {
  return parseKeywords(raw).join(', ');
}
