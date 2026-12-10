#!/usr/bin/env node
/**
 * Self-hosts the barcode decoder of the web scanner.
 *
 * expo-camera scans on the web with the browser's BarcodeDetector or, where there is none (Safari,
 * Firefox, Chrome on Windows / Linux), with the `barcode-detector` polyfill → ZXing WebAssembly.
 * By default that .wasm is downloaded from jsDelivr on the first scan. This script copies the exact
 * file the installed polyfill expects into `public/zxing/<version>/zxing_reader.wasm`;
 * `src/features/nutrition/barcodeDecoder.web.ts` points the polyfill there.
 *
 * Runs as part of `npm run build:web`. For `expo start --web`, run `npm run zxing:copy` once.
 * Fails when the installed zxing-wasm does not match the polyfill (version or SHA-256).
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = 'zxing_reader.wasm';
const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const outRoot = join(appRoot, 'public', 'zxing');

/** Nearest package.json above `file`. */
function packageJsonOf(file) {
  for (let dir = dirname(file); dir !== dirname(dir); dir = dirname(dir)) {
    const candidate = join(dir, 'package.json');
    if (existsSync(candidate)) return JSON.parse(readFileSync(candidate, 'utf8'));
  }
  throw new Error(`No package.json above ${file}`);
}

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

// Resolve from expo-camera, i.e. the copy of the polyfill the web scanner really imports.
const fromApp = createRequire(join(appRoot, 'package.json'));
const fromCamera = createRequire(fromApp.resolve('expo-camera/package.json'));
const { ZXING_WASM_VERSION: version, ZXING_WASM_SHA256: expectedSha } = fromCamera('barcode-detector/pure');
const source = createRequire(fromCamera.resolve('barcode-detector/pure')).resolve(`zxing-wasm/reader/${FILE}`);
const installed = packageJsonOf(source).version;

if (installed !== version) {
  console.error(`zxing:copy – barcode-detector expects zxing-wasm ${version}, but ${installed} is installed (${source}).`);
  process.exit(1);
}
const actualSha = sha256(source);
if (expectedSha && actualSha !== expectedSha) {
  console.error(`zxing:copy – ${FILE} SHA-256 ${actualSha} does not match the one barcode-detector expects (${expectedSha}).`);
  process.exit(1);
}

const target = join(outRoot, version, FILE);
if (existsSync(target) && sha256(target) === actualSha) {
  console.log(`zxing:copy – ${relative(appRoot, target)} is up to date.`);
} else {
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
  console.log(`zxing:copy – copied zxing-wasm ${version} to ${relative(appRoot, target)}.`);
}

// Drop other versions: the files are cached as immutable per version folder.
for (const entry of readdirSync(outRoot, { withFileTypes: true })) {
  if (entry.name !== version) rmSync(join(outRoot, entry.name), { recursive: true, force: true });
}
