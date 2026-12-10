// Builds Index.dc.html: a clickable table of contents of every artboard, grouped by canvas page and row title.
// usage: node mkindex.mjs <canvas.json> <out Index.dc.html>
import { readFileSync, writeFileSync } from 'node:fs';

const [, , canvasPath, outPath] = process.argv;
const c = JSON.parse(readFileSync(canvasPath, 'utf8'));
const pages = c.pages && c.pages.length ? c.pages : [{ id: '_', name: 'Canvas' }];
const firstId = pages[0].id;
const pageOf = (e) => e.page || firstId;
const groups = [];
for (const p of pages) {
  const notes = Object.entries(c.notes || {})
    .filter(([, n]) => n.kind === 'title1' && (n.page || firstId) === p.id)
    .map(([id, n]) => ({ id, ...n }))
    .sort((a, b) => a.y - b.y);
  const boards = Object.entries(c.boards)
    .filter(([f, b]) => pageOf(b) === p.id && f !== 'Index.dc.html')
    .map(([f, b]) => ({ f, ...b }))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = notes.map((n) => ({ title: n.text, items: [] }));
  const loose = { title: p.name, items: [] };
  for (const b of boards) {
    let idx = -1;
    notes.forEach((n, i) => { if (n.y < b.y) idx = i; });
    (idx >= 0 ? rows[idx] : loose).items.push(b);
  }
  const all = [loose, ...rows].filter((r) => r.items.length);
  groups.push({ page: p.name, rows: all });
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const split = (t) => {
  const m = /^(.*?)\s+·\s+(.*?)\s+—\s+(.*)$/.exec(t || '');
  return m ? { num: m[1], name: m[2], codes: m[3] } : { num: '', name: t || '', codes: '' };
};
let total = 0;
const sections = groups.map((g) => {
  const rowsHtml = g.rows.map((r) => {
    const items = r.items.map((b) => {
      total++;
      const t = split(b.title || b.f);
      const kind = b.expand === 'fill' ? 'Trang web' : `${b.w}×${b.h}`;
      return `        <a href="${esc(b.f)}" style="display: flex; flex-direction: column; gap: 4px; min-height: 76px; padding: 12px 14px; border-radius: 14px; background: var(--surface); border: 0.5px solid var(--sep); color: var(--label)">
          <span style="display: flex; gap: 8px; align-items: baseline"><span class="num" style="font-size: 15px; color: var(--accent-text); min-width: 28px">${esc(t.num)}</span><span style="font-size: 15px; font-weight: 600">${esc(t.name)}</span></span>
          <span style="font-size: 12px; color: var(--label-2); padding-left: 36px">${esc(t.codes)}${t.codes ? ' · ' : ''}${kind}</span>
        </a>`;
    }).join('\n');
    return `      <h3 style="margin: 8px 0 0; font-size: 15px; font-weight: 600; color: var(--label-2)">${esc(r.title)}</h3>
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px">
${items}
      </div>`;
  }).join('\n');
  return `    <section style="display: flex; flex-direction: column; gap: 10px">
      <h2 style="margin: 0; font-size: 22px; font-weight: 700">${esc(g.page)}</h2>
${rowsHtml}
    </section>`;
}).join('\n');

const css = readFileSync(new URL('./design-system.md', import.meta.url), 'utf8').match(/```css\n([\s\S]*?)```/)[1].trim();
const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<title>AuraFit – Mục lục màn hình</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
${css}
</style>
</helmet>
<div class="{{ themeClass }}" style="width: 100%; background: var(--bg); color: var(--label)">
  <div style="max-width: 1440px; margin: 0 auto; padding: 40px 40px 64px; display: flex; flex-direction: column; gap: 28px">
    <header style="display: flex; flex-direction: column; gap: 8px">
      <h1 style="margin: 0; font-size: 34px; font-weight: 700">Mục lục màn hình</h1>
      <p style="margin: 0; font-size: 15px; color: var(--label-2); max-width: 760px; line-height: 1.5">${total} artboard, nhóm theo trang của canvas. Mỗi thẻ ghi số màn, tên và mã chức năng (tra trong docs/FEATURES.md). Bấm một thẻ để mở màn đó ở chế độ Play.</p>
    </header>
${sections}
  </div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"theme":{"editor":"enum","options":["dark","light"],"default":"light"},"$preview":{"width":1440,"height":1200}}'>
class Component extends DCLogic {
  renderVals() {
    return { themeClass: 'af ' + ((this.props.theme ?? 'light') === 'light' ? 'light' : 'dark') };
  }
}
</script>
</body>
</html>
`;
writeFileSync(outPath, html);
console.log(outPath, total, 'boards');
