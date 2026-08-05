const PUBLIC_SUFFIXES_TWO_PART = new Set([
  'co.uk', 'co.jp', 'com.au', 'co.nz', 'co.in', 'co.kr', 'com.br', 'com.cn',
]);

export function normalizeDomain(input: string): string {
  if (!input || typeof input !== 'string') return '';
  let raw = input.trim();
  if (!raw) return '';
  if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
  try {
    const url = new URL(raw);
    let host = url.hostname.toLowerCase();
    if (host.startsWith('www.')) host = host.slice(4);
    return extractEtldPlusOne(host);
  } catch {
    return '';
  }
}

function extractEtldPlusOne(host: string): string {
  const parts = host.split('.');
  if (parts.length < 2) return '';
  if (parts.length >= 3) {
    const lastTwo = parts.slice(-2).join('.');
    if (PUBLIC_SUFFIXES_TWO_PART.has(lastTwo)) {
      if (parts.length < 3) return '';
      return parts.slice(-3).join('.');
    }
  }
  return parts.slice(-2).join('.');
}

export function isValidDomain(input: string): boolean {
  if (!input) return false;
  const normalized = normalizeDomain(input);
  if (!normalized) return false;
  return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(normalized);
}

export function isDuplicate(domain: string, sites: { domain: string }[]): boolean {
  const target = normalizeDomain(domain).toLowerCase();
  return sites.some((s) => s.domain.toLowerCase() === target);
}
