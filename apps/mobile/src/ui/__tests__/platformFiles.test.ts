/**
 * Metro tries every platform suffix for one extension before moving to the next extension
 * (`x.web.ts`, `x.ts`, then `x.web.tsx`, `x.tsx` …). So `x.ts` next to `x.web.tsx` silently wins on
 * web and the web file is never bundled. Keep both files of a pair on the same extension.
 */
type Dirent = { name: string; isDirectory(): boolean };
const fs = jest.requireActual<{
  readdirSync(dir: string, options: { withFileTypes: true }): Dirent[];
  existsSync(file: string): boolean;
}>('fs');
const path = jest.requireActual<{
  join(...parts: string[]): string;
  resolve(...parts: string[]): string;
  relative(from: string, to: string): string;
}>('path');
declare const __dirname: string;

const MOBILE_ROOT = path.resolve(__dirname, '../../..');
const EXTENSIONS = ['ts', 'tsx', 'js', 'jsx'];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

describe('platform-specific files', () => {
  it('pair each *.web.* / *.native.* / *.ios.* file with a base file of the same extension', () => {
    const files = ['app', 'src'].flatMap((dir) => walk(path.join(MOBILE_ROOT, dir)));
    const mismatches: string[] = [];
    for (const file of files) {
      const match = /^(.*)\.(web|native|ios|android)\.(tsx?|jsx?)$/.exec(file);
      if (!match) continue;
      const [, base, , ext] = match;
      for (const other of EXTENSIONS) {
        if (other !== ext && fs.existsSync(`${base}.${other}`)) {
          mismatches.push(`${path.relative(MOBILE_ROOT, file)} <-> ${path.relative(MOBILE_ROOT, `${base}.${other}`)}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});
