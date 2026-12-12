/** Display helpers shared by the Today v2 cards and Stats. */

/** "−638" · "+62" · "0" with a real minus sign (U+2212), grouped by `num`. */
export function signedNumber(value: number, num: (v: number) => string): string {
  const rounded = Math.round(value);
  if (rounded === 0) return '0';
  return `${rounded > 0 ? '+' : '−'}${num(Math.abs(rounded))}`;
}

/** "7–13/12" within one month, "30/11 – 6/12" across two (`dayMonth` formats "13/12"). */
export function rangeLabel(from: string, to: string, dayMonth: (day: string) => string): string {
  if (from === to) return dayMonth(from);
  return from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8, 10))}–${dayMonth(to)}` : `${dayMonth(from)} – ${dayMonth(to)}`;
}
