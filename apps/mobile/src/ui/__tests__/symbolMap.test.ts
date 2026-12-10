import { WEB_SYMBOLS, webSymbolFor } from '../symbolMap';

// Node APIs typed locally: the app's tsconfig deliberately leaves out @types/node.
type Dirent = { name: string; isDirectory(): boolean };
const fs = jest.requireActual<{
  readFileSync(file: string, encoding: 'utf8'): string;
  readFileSync(file: string): Uint8Array;
  readdirSync(dir: string): string[];
  readdirSync(dir: string, options: { withFileTypes: true }): Dirent[];
}>('fs');
const path = jest.requireActual<{
  join(...parts: string[]): string;
  dirname(file: string): string;
  resolve(...parts: string[]): string;
  relative(from: string, to: string): string;
}>('path');
const resolveModule = (id: string) => (require as unknown as { resolve(id: string): string }).resolve(id);
declare const __dirname: string;

/** Material Symbols name → code point, as shipped with expo-symbols (the fonts the web subsets are cut from). */
const MATERIAL: Record<string, number> = JSON.parse(
  fs.readFileSync(path.join(path.dirname(resolveModule('expo-symbols/package.json')), 'build/android/symbols.json'), 'utf8')
);

/** Every SF Symbol name known to the `SFSymbol` type. */
const SF_NAMES = new Set(
  [...fs.readFileSync(resolveModule('sf-symbols-typescript/dist/index.d.ts'), 'utf8').matchAll(/'([a-z0-9.]+)'/g)].map(
    (m) => m[1]!
  )
);

const MOBILE_ROOT = path.resolve(__dirname, '../../..');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' || entry.name === 'node_modules' ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) && entry.name !== 'symbolMap.ts' ? [full] : [];
  });
}

/**
 * SF Symbol names used in app/ and src/:
 * - dotted names (`house.fill`) anywhere in a string literal;
 * - one-word names (`plus`) only in icon positions (`symbol=`, `icon=`, `<SymbolIcon name=`,
 *   `icon:` / `symbol:` / `default:` / `selected:`), because words like `timer` or `left` are also
 *   ordinary strings. Anything missed still shows up at runtime as a dev warning.
 */
function usedSymbols(): Map<string, string> {
  const used = new Map<string, string>();
  const add = (name: string, file: string) => {
    if (SF_NAMES.has(name) && !used.has(name)) used.set(name, path.relative(MOBILE_ROOT, file));
  };
  const dotted = /['"`]([a-z0-9]+(?:\.[a-z0-9]+)+)['"`]/g;
  const iconProp =
    /(?:<SymbolIcon\b[^>]*?\bname|\b(?:symbol|icon))\s*=\s*\{?\s*['"]([a-z0-9]+)['"]|\b(?:icon|symbol|default|selected)\s*:\s*['"]([a-z0-9]+)['"]/g;
  for (const file of [...sourceFiles(path.join(MOBILE_ROOT, 'app')), ...sourceFiles(path.join(MOBILE_ROOT, 'src'))]) {
    const source = fs.readFileSync(file, 'utf8');
    for (const m of source.matchAll(dotted)) add(m[1]!, file);
    for (const m of source.matchAll(iconProp)) add((m[1] ?? m[2])!, file);
  }
  return used;
}

describe('web symbol map (SF Symbols → Material Symbols)', () => {
  it.each(Object.entries(WEB_SYMBOLS))('%s → a real Material Symbol with the right code point', (_sf, glyph) => {
    expect(MATERIAL[glyph.name]).toBeDefined();
    // On failure the expected value is the code point to write in symbolMap.ts.
    expect(glyph.codepoint.toString(16)).toBe(MATERIAL[glyph.name]!.toString(16));
    expect(glyph.scale).toBeGreaterThanOrEqual(0.8);
    expect(glyph.scale).toBeLessThanOrEqual(2.5);
  });

  it('maps every SF Symbol used in app/ and src/', () => {
    const used = usedSymbols();
    expect(used.size).toBeGreaterThan(40); // the scan itself works
    const missing = [...used]
      .filter(([name]) => !webSymbolFor(name as never))
      .map(([name, file]) => `${name} (${file})`);
    // Add each to src/ui/symbolMap.ts.
    expect(missing).toEqual([]);
  });

  it('returns undefined for unmapped names', () => {
    expect(webSymbolFor('house')).toEqual(WEB_SYMBOLS.house);
    expect(webSymbolFor('airplane')).toBeUndefined();
  });
});

describe('web icon fonts (assets/fonts/icons, built from the map)', () => {
  const FONT_DIR = path.join(MOBILE_ROOT, 'assets/fonts/icons');
  const { readCodePoints } = jest.requireActual<{ readCodePoints(font: Uint8Array): Set<number> }>(
    path.join(MOBILE_ROOT, 'scripts/font-cmap.js')
  );
  const REGENERATE = 'run `npm run icons:subset` in apps/mobile and commit assets/fonts/icons/';
  const hex = (codepoint: number) => `U+${codepoint.toString(16).toUpperCase()}`;

  /** Font files Symbol.web.tsx loads. */
  const required = [
    ...fs
      .readFileSync(path.join(MOBILE_ROOT, 'src/ui/Symbol.web.tsx'), 'utf8')
      .matchAll(/require\(\s*'\.\.\/\.\.\/assets\/fonts\/icons\/([^']+)'\s*\)/g),
  ].map((m) => m[1]!);

  it('Symbol.web.tsx loads exactly the generated fonts', () => {
    expect(required.length).toBeGreaterThan(0); // the scan itself works
    const generated = fs.readdirSync(FONT_DIR).filter((file) => file.endsWith('.woff2'));
    expect([...required].sort()).toEqual(generated.sort());
  });

  it.each(required)('%s holds exactly the code points of symbolMap.ts', (file) => {
    // Outline glyphs live in the plain fonts, `.fill` glyphs in the *-filled ones (see FACES).
    const fill = file.includes('-filled');
    const expected = new Map(
      Object.values(WEB_SYMBOLS)
        .filter((glyph) => glyph.fill === fill)
        .map((glyph) => [glyph.codepoint, glyph.name] as const)
    );
    const inFont = readCodePoints(fs.readFileSync(path.join(FONT_DIR, file)));
    const problems = [
      ...[...expected]
        .filter(([codepoint]) => !inFont.has(codepoint))
        .map(([codepoint, name]) => `missing ${name} (${hex(codepoint)})`),
      ...[...inFont].filter((codepoint) => !expected.has(codepoint)).map((codepoint) => `unused ${hex(codepoint)}`),
    ].map((problem) => `${file}: ${problem} – ${REGENERATE}`);
    expect(problems).toEqual([]);
  });
});
