/**
 * Numbers typed into the manual-add forms ("1,5", "1.5", "½", "1.200"). The iOS decimal pad shows
 * the locale's separator, but web / hardware keyboards may type either, so both are accepted:
 * - "," and "." both mean a decimal point ("12,5" = "12.5");
 * - with both, the last one is the decimal point ("1.234,5" / "1,234.5");
 * - in Vietnamese "1.200" (a dot followed by groups of exactly 3 digits) is a thousands separator.
 */
export function parseDecimal(text: string, locale: 'vi-VN' | 'en-US' = 'vi-VN'): number | null {
  let s = text.trim().replace(/\s+/g, '');
  if (!s) return null;
  let half = 0;
  if (s.endsWith('½')) {
    half = 0.5;
    s = s.slice(0, -1);
    if (!s) return 0.5;
  }
  const comma = s.lastIndexOf(',');
  const dot = s.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    const decimal = comma > dot ? ',' : '.';
    const group = decimal === ',' ? '.' : ',';
    s = s.split(group).join('').replace(decimal, '.');
  } else if (comma >= 0) {
    if (s.indexOf(',') !== comma) return null;
    s = s.replace(',', '.');
  } else if (dot >= 0 && locale === 'vi-VN' && /^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) {
    s = s.split('.').join('');
  }
  if (!/^\d*\.?\d*$/.test(s) || s === '.' || (half && s.includes('.'))) return null;
  const n = Number(s) + half;
  return Number.isFinite(n) ? n : null;
}

/** A number for an input field: no grouping, the locale's decimal separator, ≤ `digits` decimals. */
export function formatDecimal(value: number, locale: 'vi-VN' | 'en-US' = 'vi-VN', digits = 2): string {
  if (!Number.isFinite(value)) return '';
  const r = Math.round(value * 10 ** digits) / 10 ** digits;
  const s = String(r);
  return locale === 'vi-VN' ? s.replace('.', ',') : s;
}
