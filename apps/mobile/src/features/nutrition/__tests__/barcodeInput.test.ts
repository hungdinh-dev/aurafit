import { normalizeBarcode } from '../barcodeInput';

describe('normalizeBarcode', () => {
  it('accepts EAN-13 and strips spaces / dashes', () => {
    expect(normalizeBarcode('8934563138165')).toBe('8934563138165');
    expect(normalizeBarcode(' 893 4563-138165 ')).toBe('8934563138165');
  });

  it('keeps UPC-A at 12 digits, like the camera reports it', () => {
    expect(normalizeBarcode('036000291452')).toBe('036000291452');
    expect(normalizeBarcode('0036000291452')).toBe('036000291452');
  });

  it('accepts 8-digit and GTIN-14 codes', () => {
    expect(normalizeBarcode('96385074')).toBe('96385074');
    expect(normalizeBarcode('10036000291459')).toBe('10036000291459');
  });

  it('rejects typos, wrong lengths and non-digits', () => {
    expect(normalizeBarcode('8934563138166')).toBeNull();
    expect(normalizeBarcode('12345')).toBeNull();
    expect(normalizeBarcode('893456313816')).toBeNull();
    expect(normalizeBarcode('89345631381a5')).toBeNull();
    expect(normalizeBarcode('')).toBeNull();
  });
});
