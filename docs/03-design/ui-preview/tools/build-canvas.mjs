// Adds pages, rows of boards and row-title notes to a canvas.json, leaving existing entries untouched.
// usage: node build-canvas.mjs <canvas.json in> <layout.json> <project dir with .dc.html files> <canvas.json out>
// layout.json: { "pages":[{"id","name"}], "rows":[{"page","note","title","files":["X.dc.html",…],"titles":{…}}],
//                "titles": { "X.dc.html": "42 · Công cụ — CAL-01" }, "notes": { id: {…} } (extra notes, merged) }
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , inPath, layoutPath, projDir, outPath] = process.argv;
const c = JSON.parse(readFileSync(inPath, 'utf8'));
const L = JSON.parse(readFileSync(layoutPath, 'utf8'));
const GAP_X = 80, TITLE_TO_ROW = 260, ROW_TO_TITLE = 80;

// pages: keep existing, append new ones in order
c.pages = c.pages || [];
for (const p of L.pages) if (!c.pages.find((q) => q.id === p.id)) c.pages.push(p);
const firstPage = c.pages[0].id;

const size = (f) => {
  const src = readFileSync(join(projDir, f), 'utf8');
  const m = /"\$preview"\s*:\s*\{\s*"width"\s*:\s*(\d+)\s*,\s*"height"\s*:\s*(\d+)/.exec(src);
  if (!m) throw new Error('no $preview in ' + f);
  return { w: +m[1], h: +m[2] };
};
// bottom of existing content per page (boards + notes)
const bottom = {};
for (const [, b] of Object.entries(c.boards)) {
  const p = b.page || firstPage;
  bottom[p] = Math.max(bottom[p] ?? -Infinity, b.y + b.h);
}
const placed = [];
for (const row of L.rows) {
  const p = row.page;
  const titleY = bottom[p] === undefined ? 0 : bottom[p] + ROW_TO_TITLE;
  const y = titleY + TITLE_TO_ROW;
  let x = 0, maxH = 0;
  for (const f of row.files) {
    if (c.boards[f]) throw new Error('board already exists: ' + f);
    const { w, h } = size(f);
    const page = w >= 1280;
    const title = L.titles[f];
    if (!title) throw new Error('no title for ' + f);
    c.boards[f] = { x, y, w, h, title, ...(p !== firstPage ? { page: p } : {}), ...(page ? { expand: 'fill' } : {}), is_interactive: true, radius: page ? 12 : 36 };
    c.order.push(f);
    placed.push(f);
    x += w + GAP_X;
    maxH = Math.max(maxH, h);
  }
  c.notes[row.note] = { x: 0, y: titleY, text: row.title, kind: 'title1', maxW: x - GAP_X, ...(p !== firstPage ? { page: p } : {}) };
  bottom[p] = y + maxH;
}
Object.assign(c.notes, L.notes || {});
// overlap check per page
const rects = [];
for (const [f, b] of Object.entries(c.boards)) rects.push({ f, p: b.page || firstPage, x: b.x, y: b.y, w: b.w, h: b.h });
for (const [id, n] of Object.entries(c.notes)) if (n.kind === 'title1') rects.push({ f: 'note:' + id, p: n.page || firstPage, x: n.x, y: n.y, w: n.maxW || 1000, h: 90 });
for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
  const a = rects[i], b = rects[j];
  if (a.p !== b.p) continue;
  if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) console.log('OVERLAP', a.f, b.f);
}
writeFileSync(outPath, JSON.stringify(c, null, 2) + '\n');
console.log('placed', placed.length, 'boards; pages:', c.pages.map((p) => p.id).join(','));
