/**
 * Web: self-hosted barcode decoder.
 *
 * expo-camera scans with the browser's BarcodeDetector or, where there is none (Safari, Firefox,
 * Chrome on Windows / Linux), with the `barcode-detector` polyfill → ZXing WebAssembly. By default
 * the polyfill downloads its .wasm from jsDelivr on the first scan (fails offline, needs a CSP
 * exception). `npm run zxing:copy` (part of `build:web`) copies that exact file to
 * `public/zxing/<zxing-wasm version>/`, and this module points the polyfill there before the camera
 * starts scanning. The version folder keeps the URL unique per release, so it can be cached forever.
 */
import { useEffect, useState } from 'react';

type ZXingLocateFile = (path: string, prefix: string) => string;

/** The part of `barcode-detector` used here (same module instance expo-camera imports). */
export interface ZXingConfigurable {
  ZXING_WASM_VERSION: string;
  setZXingModuleOverrides(overrides: { locateFile: ZXingLocateFile }): void;
}

/** URL of a self-hosted ZXing file, e.g. `/zxing/3.1.6/zxing_reader.wasm`. */
export function zxingFileUrl(file: string, version: string, baseUrl = ''): string {
  return `${baseUrl.replace(/\/+$/, '')}/zxing/${encodeURIComponent(version)}/${file}`;
}

/** Emscripten `locateFile`: .wasm from our own origin, anything else as the library resolves it. */
export function selfHostedLocateFile(version: string, baseUrl = ''): ZXingLocateFile {
  return (path, prefix) => (path.endsWith('.wasm') ? zxingFileUrl(path, version, baseUrl) : prefix + path);
}

/** Browsers with a built-in BarcodeDetector (Chrome on Android / macOS) never load the polyfill. */
function hasBuiltInDetector(): boolean {
  return typeof (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector === 'function';
}

let preparing: Promise<void> | null = null;
let prepared = false;

/**
 * Configures the polyfill once per page. Must run before expo-camera's first `detect()`: the
 * barcode screen waits for it before mounting the camera. Never rejects – if the polyfill chunk
 * cannot load (offline), the camera mounts anyway and manual entry stays available.
 */
export function prepareBarcodeDecoder(
  load: () => Promise<ZXingConfigurable> = () => import('barcode-detector'),
): Promise<void> {
  // Checked before the polyfill is loaded: importing it installs a global BarcodeDetector.
  if (!preparing && hasBuiltInDetector()) return Promise.resolve();
  preparing ??= load().then(
    (zxing) => {
      zxing.setZXingModuleOverrides({
        locateFile: selfHostedLocateFile(zxing.ZXING_WASM_VERSION, process.env.EXPO_BASE_URL ?? ''),
      });
      prepared = true;
    },
    (error: unknown) => {
      preparing = null; // retry on the next visit
      if (__DEV__) console.warn('[AuraFit] Could not load the barcode decoder polyfill.', error);
    },
  );
  return preparing;
}

/** False until the polyfill points at the self-hosted .wasm (immediately true with a built-in detector). */
export function useBarcodeDecoderReady(): boolean {
  const [ready, setReady] = useState(() => prepared || (!preparing && hasBuiltInDetector()));
  useEffect(() => {
    if (ready) return;
    let mounted = true;
    void prepareBarcodeDecoder().then(() => {
      if (mounted) setReady(true);
    });
    return () => {
      mounted = false;
    };
  }, [ready]);
  return ready;
}
