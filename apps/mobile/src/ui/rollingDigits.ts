/** One character of a `RollingNumber`: digits roll, everything else ("." "," "−" "+" " ") stays put. */
export type RollingChar = {
  /** Stable key, counted from the right, so "999" → "1.000" keeps the ones/tens/hundreds columns. */
  key: string;
  char: string;
  /** 0–9 for an ASCII digit, otherwise null. */
  digit: number | null;
  /** Position among the digits only, left to right (drives the per-column stagger). */
  order: number;
};

/** Splits an already formatted value ("1.790", "−954", "17,6") into rolling columns. */
export function splitRolling(value: string): RollingChar[] {
  const chars = Array.from(value);
  const out: RollingChar[] = [];
  let order = 0;
  chars.forEach((char, i) => {
    const code = char.charCodeAt(0);
    const isDigit = char.length === 1 && code >= 48 && code <= 57;
    out.push({
      key: `${chars.length - i}${isDigit ? 'd' : 's'}`,
      char,
      digit: isDigit ? code - 48 : null,
      order: isDigit ? order++ : -1,
    });
  });
  return out;
}
