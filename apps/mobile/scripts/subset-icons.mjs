#!/usr/bin/env node
/**
 * `npm run icons:subset` – cuts the Material Symbols fonts down to the glyphs in src/ui/symbolMap.ts.
 *
 * Web draws icons with these fonts (src/ui/Symbol.web.tsx); the full static fonts are 1–1.5 MB each,
 * the subsets a few KB. Run it after changing symbolMap.ts and commit the files it writes to
 * assets/fonts/icons/ (src/ui/__tests__/symbolMap.test.ts fails until the fonts match the map).
 *
 * Output: one WOFF2 per face in FACES (weight × outlined/filled), holding the code points of the map
 * entries with that `fill`; glyphs are addressed by code point (no name ligatures) and render exactly
 * as with the full fonts. Deterministic: same map + source fonts + subset-font version → same bytes.
 * The fonts are Material Symbols by Google (Apache License 2.0), from @expo-google-fonts/material-symbols.
 */
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import subsetFont from 'subset-font';

const require = createRequire(import.meta.url);
const { readCodePoints } = require('./font-cmap.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAP_FILE = path.join(ROOT, 'src/ui/symbolMap.ts');
const OUT_DIR = path.join(ROOT, 'assets/fonts/icons');

/** Keep in sync with FACES in src/ui/Symbol.web.tsx (the test checks every file it requires). */
const FACES = [
  { file: 'material-symbols-400.woff2', source: '400Regular/MaterialSymbols_400Regular.ttf', fill: false },
  { file: 'material-symbols-400-filled.woff2', source: '400Regular_Filled/MaterialSymbols_400Regular_Filled.ttf', fill: true },
  { file: 'material-symbols-600.woff2', source: '600SemiBold/MaterialSymbols_600SemiBold.ttf', fill: false },
  { file: 'material-symbols-600-filled.woff2', source: '600SemiBold_Filled/MaterialSymbols_600SemiBold_Filled.ttf', fill: true },
];

const hex = (codepoint) => `U+${codepoint.toString(16).toUpperCase()}`;

/** `outline('name', 0xe5ca, …)` / `filled(…)` entries of symbolMap.ts → glyphs per fill. */
async function readMap() {
  const source = await readFile(MAP_FILE, 'utf8');
  const glyphs = { outline: new Map(), filled: new Map() };
  for (const [, kind, name, codepoint] of source.matchAll(/\b(outline|filled)\(\s*'([a-z0-9_]+)'\s*,\s*0x([0-9a-fA-F]+)\b/g)) {
    glyphs[kind].set(parseInt(codepoint, 16), name);
  }
  if (glyphs.outline.size + glyphs.filled.size === 0) {
    throw new Error(`No outline(…)/filled(…) entries found in ${path.relative(ROOT, MAP_FILE)} – did its format change?`);
  }
  return glyphs;
}

async function main() {
  const map = await readMap();
  await mkdir(OUT_DIR, { recursive: true });
  const report = [];

  for (const face of FACES) {
    const glyphs = face.fill ? map.filled : map.outline;
    const codepoints = [...glyphs.keys()].sort((a, b) => a - b);
    const font = await readFile(require.resolve(`@expo-google-fonts/material-symbols/${face.source}`));

    const available = readCodePoints(font);
    const absent = codepoints.filter((cp) => !available.has(cp));
    if (absent.length > 0) {
      throw new Error(
        `${face.source} has no glyph for ${absent.map((cp) => `${glyphs.get(cp)} (${hex(cp)})`).join(', ')} – fix the code point in src/ui/symbolMap.ts.`
      );
    }

    const subset = await subsetFont(font, String.fromCodePoint(...codepoints), {
      targetFormat: 'woff2',
      // Keep GSUB with its closure: the Filled fonts swap many glyphs for alternates through the
      // required `rclt` feature, so dropping it changes their shapes. The name ligatures (`rlig`)
      // fall away by themselves, as no letters are kept. STAT/meta only describe the family.
      dropTables: ['STAT', 'meta'],
    });

    const written = [...readCodePoints(subset)].sort((a, b) => a - b);
    if (written.join() !== codepoints.join()) {
      throw new Error(`${face.file}: subset holds ${written.length} code points, expected ${codepoints.length}.`);
    }
    await writeFile(path.join(OUT_DIR, face.file), subset);
    report.push(`${face.file.padEnd(36)} ${String(codepoints.length).padStart(3)} glyphs ${String(subset.length).padStart(7)} B`);
  }

  // Drop fonts of faces that no longer exist, so stale files are not shipped.
  const keep = new Set(FACES.map((face) => face.file));
  for (const file of await readdir(OUT_DIR)) {
    if (file.endsWith('.woff2') && !keep.has(file)) {
      await rm(path.join(OUT_DIR, file));
      report.push(`${file} removed`);
    }
  }

  console.log(`Icon fonts → ${path.relative(ROOT, OUT_DIR)}\n${report.join('\n')}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
