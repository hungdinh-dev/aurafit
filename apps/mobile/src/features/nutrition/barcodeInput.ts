/**
 * Typed barcodes (NUT-07 manual entry on the web scanner). Retail food codes are GTINs:
 * EAN-8 / UPC-E (8 digits), UPC-A (12), EAN-13 (13), GTIN-14 (14).
 */

/** GS1 mod-10 check digit of a 12/13/14-digit GTIN. */
function hasValidCheckDigit(digits: string): boolean {
  let sum = 0;
  for (let i = digits.length - 2, weight = 3; i >= 0; i--, weight = weight === 3 ? 1 : 3) {
    sum += Number(digits[i]) * weight;
  }
  return (10 - (sum % 10)) % 10 === Number(digits[digits.length - 1]);
}

/**
 * Cleans a typed barcode, or `null` when it cannot be a retail code (wrong length, typo in the
 * check digit). 8-digit codes are kept as typed: UPC-E check digits use a different rule.
 * A 13-digit code starting with 0 is a UPC-A: the scanner reports those as 12 digits (expo-camera
 * strips the leading 0 on iOS, browsers return UPC-A), so typed codes match scanned ones.
 */
export function normalizeBarcode(input: string): string | null {
  const digits = input.replace(/[\s-]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  if (digits.length === 8) return digits;
  if (digits.length < 12 || digits.length > 14 || !hasValidCheckDigit(digits)) return null;
  return digits.length === 13 && digits.startsWith('0') ? digits.slice(1) : digits;
}
