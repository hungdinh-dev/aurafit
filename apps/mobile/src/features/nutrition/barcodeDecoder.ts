/**
 * Native: expo-camera decodes barcodes with the platform scanner, nothing to prepare.
 * Web (`barcodeDecoder.web.ts`) first points the ZXing WebAssembly polyfill at the self-hosted file.
 */
export function useBarcodeDecoderReady(): boolean {
  return true;
}
