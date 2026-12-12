/**
 * UI-01 line icon set (src/ui/icons/glyphs.ts): every glyph is a well-formed path on the 24 grid,
 * every name is an SF Symbol the web map knows, and every icon the app shows through the line set
 * (ListRow / InfoRow / IconTile `icon`, onboarding options, score rows, tabs, bare header buttons)
 * has a glyph – otherwise it would fall back to the SF / Material symbol and break the set.
 */
import { FILLED_GLYPHS, LINE_GLYPHS, type LineGlyph } from '../icons/glyphs';
import { WEB_SYMBOLS } from '../symbolMap';

type Dirent = { name: string; isDirectory(): boolean };
const fs = jest.requireActual<{
  readFileSync(file: string, encoding: 'utf8'): string;
  readdirSync(dir: string, options: { withFileTypes: true }): Dirent[];
}>('fs');
const path = jest.requireActual<{
  join(...parts: string[]): string;
  resolve(...parts: string[]): string;
  relative(from: string, to: string): string;
}>('path');
const resolveModule = (id: string) => (require as unknown as { resolve(id: string): string }).resolve(id);
declare const __dirname: string;

const MOBILE_ROOT = path.resolve(__dirname, '../../..');
const SF_NAMES = new Set(
  [...fs.readFileSync(resolveModule('sf-symbols-typescript/dist/index.d.ts'), 'utf8').matchAll(/'([a-z0-9.]+)'/g)].map(
    (m) => m[1]!
  )
);

const has = (map: object, name: string) => Object.prototype.hasOwnProperty.call(map, name);

// --- A small SVG path reader: command arity, numbers and the 24 grid. ---------------------------

const ARITY: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** Problems of one path string (empty = fine): unknown tokens, dangling numbers, points off the grid. */
function pathProblems(d: string): string[] {
  const problems: string[] = [];
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)/g) ?? [];
  if (tokens.join('').length !== d.replace(/[\s,]/g, '').length) problems.push('unparsed characters');
  let i = 0;
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let cmd = '';
  const point = (px: number, py: number) => {
    if (px < 0 || px > 24 || py < 0 || py > 24) problems.push(`point ${px.toFixed(2)},${py.toFixed(2)} off the grid`);
  };
  while (i < tokens.length) {
    const token = tokens[i]!;
    if (/[a-zA-Z]/.test(token)) {
      cmd = token;
      i++;
      if (!(cmd.toLowerCase() in ARITY)) {
        problems.push(`unknown command ${cmd}`);
        return problems;
      }
      if (cmd.toLowerCase() === 'z') {
        x = startX;
        y = startY;
        continue;
      }
    } else if (!cmd || cmd.toLowerCase() === 'z') {
      problems.push(`number ${token} without a command`);
      return problems;
    }
    const n = ARITY[cmd.toLowerCase()]!;
    const args = tokens.slice(i, i + n).map(Number);
    if (args.length < n || args.some((v) => Number.isNaN(v))) {
      problems.push(`${cmd} needs ${n} numbers`);
      return problems;
    }
    i += n;
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    switch (cmd.toLowerCase()) {
      case 'h':
        x = ox + args[0]!;
        break;
      case 'v':
        y = oy + args[0]!;
        break;
      case 'a':
        x = ox + args[5]!;
        y = oy + args[6]!;
        break;
      default:
        for (let k = 0; k < n - 2; k += 2) point(ox + args[k]!, oy + args[k + 1]!);
        x = ox + args[n - 2]!;
        y = oy + args[n - 1]!;
    }
    point(x, y);
    if (cmd.toLowerCase() === 'm') {
      startX = x;
      startY = y;
      cmd = rel ? 'l' : 'L'; // extra pairs after a move are line-tos
    }
  }
  return problems;
}

describe('line glyphs (icons/glyphs.ts)', () => {
  const all: [string, LineGlyph][] = [
    ...Object.entries(LINE_GLYPHS).map(([name, glyph]) => [name, glyph] as [string, LineGlyph]),
    ...Object.entries(FILLED_GLYPHS).map(([name, glyph]) => [`${name} (filled)`, glyph] as [string, LineGlyph]),
  ];

  it.each(all)('%s is a well-formed path on the 24 grid', (_name, glyph) => {
    expect(glyph.d || glyph.solid).toBeTruthy();
    expect([...(glyph.d ? pathProblems(glyph.d) : []), ...(glyph.solid ? pathProblems(glyph.solid) : [])]).toEqual([]);
  });

  it('uses SF Symbol names that the web symbol map knows (SymbolIcon fallback)', () => {
    const names = [...Object.keys(LINE_GLYPHS), ...Object.keys(FILLED_GLYPHS)];
    expect(names.filter((name) => !SF_NAMES.has(name))).toEqual([]);
    expect(names.filter((name) => !has(WEB_SYMBOLS, name))).toEqual([]);
  });

  it('has a solid glyph for every selected tab icon', () => {
    for (const name of ['house.fill', 'book.fill', 'dumbbell.fill', 'person.fill']) expect(has(FILLED_GLYPHS, name)).toBe(true);
  });
});

// --- Icons the app draws with the line set -------------------------------------------------------

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' || entry.name === 'node_modules' ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

const quoted = (text: string) => [...text.matchAll(/['"]([a-z0-9]+(?:\.[a-z0-9]+)*)['"]/g)].map((m) => m[1]!);

/** Icon maps fed to ListRow / IconTile / OptionCard. */
const ICON_MAPS = /\b(?:PILLAR_ICONS|FACTOR_ICONS|LEGAL_ICONS|KIND_SYMBOL|OPTION_SYMBOLS)\b[^=]*=\s*\{([\s\S]*?)\n\};/g;

/**
 * SF names shown through the line set: `icon=` props (literal or in a ternary), `icon:` keys,
 * the icon maps above, the tab icons and the symbols of icon-only GlassButtons.
 */
function lineIconNames(): Map<string, string> {
  const used = new Map<string, string>();
  const add = (names: string[], file: string) => {
    for (const name of names) if (SF_NAMES.has(name) && !used.has(name)) used.set(name, path.relative(MOBILE_ROOT, file));
  };
  for (const file of [...sourceFiles(path.join(MOBILE_ROOT, 'app')), ...sourceFiles(path.join(MOBILE_ROOT, 'src'))]) {
    const source = fs.readFileSync(file, 'utf8');
    for (const m of source.matchAll(/\bicon=(?:"([^"]+)"|\{([^\n]*)\})/g)) add(m[1] ? [m[1]] : quoted(m[2]!), file);
    for (const m of source.matchAll(/\b(?:icon|selected)\s*:\s*('[^']+')/g)) add(quoted(m[1]!), file);
    for (const m of source.matchAll(ICON_MAPS)) add(quoted(m[1]!), file);
    for (const m of source.matchAll(/<GlassButton\b([\s\S]*?)\/>/g)) {
      const props = m[1]!;
      if (/\blabel=|\bprominent\b|\boverMedia\b/.test(props)) continue;
      add(quoted(/\bsymbol=([^\n]*)/.exec(props)?.[1] ?? ''), file);
    }
  }
  return used;
}

describe('icons drawn with the line set', () => {
  it('all have a glyph', () => {
    const used = lineIconNames();
    expect(used.size).toBeGreaterThan(50); // the scan itself works
    const missing = [...used].filter(([name]) => !has(LINE_GLYPHS, name)).map(([name, file]) => `${name} (${file})`);
    // Draw each in src/ui/icons/glyphs.ts (24 grid, stroke 1.8, round caps).
    expect(missing).toEqual([]);
  });
});
