// Replaces the shared token lines (.af.dark{--bg:…}, .af.light{--bg:…}) in artboards with the final
// values from tools/design-system.md, so every screen uses the same token set. Screen-specific rules stay.
// usage: node normalize-tokens.mjs <file.dc.html>...
import { readFileSync, writeFileSync } from 'node:fs';

const css = readFileSync(new URL('./design-system.md', import.meta.url), 'utf8').match(/```css\n([\s\S]*?)```/)[1];
const darkLine = css.split('\n').find((l) => l.startsWith('.af.dark{--bg:'));
const lightLine = css.split('\n').find((l) => l.startsWith('.af.light{--bg:'));
if (!darkLine || !lightLine) throw new Error('token lines not found');
for (const f of process.argv.slice(2)) {
  let s = readFileSync(f, 'utf8');
  let n = 0;
  s = s.replace(/^\s*\.af\.dark\{--bg:[^\n]*$/m, () => (n++, darkLine));
  s = s.replace(/^\s*\.af\.light\{--bg:[^\n]*$/m, () => (n++, lightLine));
  // the shared helper rules that were added after some files were written
  if (!s.includes('.af .scroll>*{flex-shrink:0}') && s.includes('.af .scroll::-webkit-scrollbar{display:none}'))
    s = s.replace('.af .scroll::-webkit-scrollbar{display:none}', '.af .scroll::-webkit-scrollbar{display:none}\n.af .scroll>*{flex-shrink:0}');
  writeFileSync(f, s);
  console.log(`${n === 2 ? 'ok  ' : 'MISS'} ${f} (${n} lines)`);
}
