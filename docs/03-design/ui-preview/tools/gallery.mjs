// Renders artboards (static, via render2) in one or more themes and writes a gallery page of iframes.
// usage: node gallery.mjs <galleryName> <w> <h> <scale> <themes comma list> <file.dc.html>...
//   w,h = artboard frame size (phone 390 844; page 1440 1200). themes e.g. "dark,light" or "-" (no theme prop)
// Output: <OS temp>/aurafit-preview/tmp/g/<galleryName>.html (+ one folder of rendered frames). Serve that folder to view.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';
import { renderFile } from './render2.mjs';

const root = join(tmpdir(), 'aurafit-preview');
const [, , name, w, h, scale, themesArg, ...files] = process.argv;
const themes = themesArg === '-' ? [null] : themesArg.split(',');
const dir = join(root, 'tmp', 'g', name);
mkdirSync(dir, { recursive: true });
const cells = [];
for (const fArg of files) {
  const [f, extra] = fArg.split('@');
  const extraProps = Object.fromEntries((extra || '').split(',').filter(Boolean).map((kv) => kv.split('=')));
  const src = readFileSync(f, 'utf8');
  const pv = /"\$preview"\s*:\s*\{\s*"width"\s*:\s*(\d+)\s*,\s*"height"\s*:\s*(\d+)/.exec(src);
  const fw = pv ? +pv[1] : +w, fh = pv ? +pv[2] : +h;
  for (const t of themes) {
    const opts = { props: { ...extraProps, ...(t ? { theme: t } : {}) } };
    let html, missing;
    try {
      const r = renderFile(f, opts);
      html = r.html; missing = [...r.ctx.missing];
      html = `<!doctype html><meta charset="utf-8">${r.ctx.helmets.join('\n')}<body style="margin:0">${html}</body>`;
    } catch (e) {
      html = `<pre style="color:red">${String(e.stack || e)}</pre>`; missing = ['RENDER ERROR'];
    }
    const tag = extra ? '-' + extra.replace(/[^A-Za-z0-9]+/g, '_') : '';
    const out = `${basename(f, '.dc.html')}${tag}${t ? '-' + t : ''}.html`;
    writeFileSync(join(dir, out), html);
    cells.push({ out, label: basename(f) + (extra ? ' [' + extra + ']' : '') + (t ? ' · ' + t : ''), fw, fh, missing });
  }
}
const s = +scale;
const page = `<!doctype html><meta charset="utf-8"><title>${name}</title>
<style>body{margin:0;background:#777;font:12px system-ui;color:#fff}.g{display:flex;flex-wrap:wrap;gap:16px;padding:16px;align-items:flex-start}
.c{display:flex;flex-direction:column;gap:4px}.f{overflow:hidden;border-radius:6px;background:#fff}.m{color:#ffd400;max-width:400px}</style>
<div class="g">${cells.map((c) => `<div class="c"><div>${c.label}</div>${c.missing.length ? `<div class="m">unresolved: ${c.missing.join(' | ')}</div>` : ''}
<div class="f" style="width:${c.fw * s}px;height:${c.fh * s}px"><iframe data-name="${c.label}" src="${name}/${c.out}" style="width:${c.fw}px;height:${c.fh}px;border:0;transform:scale(${s});transform-origin:0 0"></iframe></div></div>`).join('\n')}</div>`;
writeFileSync(join(root, 'tmp', 'g', name + '.html'), page);
console.log(`tmp/g/${name}.html  (${cells.length} cells)`);
for (const c of cells) if (c.missing.length) console.log('  ' + c.label + ': ' + c.missing.join(' | '));
