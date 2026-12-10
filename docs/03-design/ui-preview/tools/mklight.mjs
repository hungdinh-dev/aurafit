// Makes a light-theme copy of a token-based artboard: X.dc.html -> XLight.dc.html (or a given suffix).
// The copy differs only in the theme default (data-props + renderVals fallback) and the <title>.
// usage: node mklight.mjs <src.dc.html> [outDir] [Suffix=Light] [theme=light]
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const [, , src, outDir = dirname(src), suffix = 'Light', theme = 'light'] = process.argv;
const other = theme === 'light' ? 'dark' : 'light';
let s = readFileSync(src, 'utf8');
const before = s;
// data-props default
s = s.replace(/("theme"\s*:\s*\{[^}]*"default"\s*:\s*")(dark|light)(")/, `$1${theme}$3`);
// renderVals fallback: this.props.theme ?? 'dark'
s = s.replace(/(this\.props\.theme\s*\?\?\s*)(['"])(dark|light)\2/g, `$1$2${theme}$2`);
if (s === before) throw new Error('no theme default found in ' + src);
if (!new RegExp(`"default"\\s*:\\s*"${theme}"`).test(s)) throw new Error('data-props default not switched in ' + src);
if (new RegExp(`this\\.props\\.theme\\s*\\?\\?\\s*['"]${other}['"]`).test(s)) throw new Error('renderVals fallback not switched in ' + src);
s = s.replace(/<title>([^<]*)<\/title>/, (_, t) => `<title>${t} (${theme === 'light' ? 'sáng' : 'tối'})</title>`);
const out = join(outDir, basename(src).replace(/\.dc\.html$/, `${suffix}.dc.html`));
writeFileSync(out, s);
console.log(out);
