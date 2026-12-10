// Static renderer for .dc.html files, for local checks only (the real runtime lives in the artifact).
// Supports {{ holes }}, nested <sc-if>/<sc-for>, <dc-import> of sibling files, helmet styles.
// usage: node render2.mjs <file.dc.html> <out.html> ['{"props":{…},"state":{…}}']
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

class DCLogic {
  constructor(props) { this.props = props || {}; this.state = {}; }
  setState(s) { Object.assign(this.state, typeof s === 'function' ? s(this.state) : s); }
  forceUpdate() {}
}

const parseFile = (path) => {
  const src = readFileSync(path, 'utf8');
  const xs = src.indexOf('<x-dc>'), xe = src.lastIndexOf('</x-dc>');
  let body = src.slice(xs + 6, xe);
  let helmet = '';
  body = body.replace(/<helmet>([\s\S]*?)<\/helmet>/, (_, h) => ((helmet = h), ''));
  const sm = src.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/);
  return { body, helmet, js: sm ? sm[1] : 'class Component extends DCLogic { renderVals() { return {}; } }' };
};

const look = (scope, path) => {
  path = path.trim();
  if (path === 'true') return true;
  if (path === 'false') return false;
  if (path === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(path)) return +path;
  if (/^'.*'$|^".*"$/.test(path)) return path.slice(1, -1);
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), scope);
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');

// Replace holes in a plain segment (no control tags inside).
const fillSegment = (html, scope, missing) =>
  html
    // drop event handlers
    .replace(/\s(on[A-Z]\w*)="\{\{[^}]*\}\}"/g, '')
    // whole-value attribute holes: booleans toggle the attribute
    .replace(/\s([\w:-]+)="\{\{\s*([^}]+?)\s*\}\}"/g, (m, attr, p) => {
      const v = look(scope, p);
      if (v === undefined) missing.add(p);
      if (v === false || v == null) return '';
      if (v === true) return ` ${attr}`;
      if (typeof v === 'function') return '';
      return ` ${attr}="${escAttr(v)}"`;
    })
    .replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, p) => {
      const v = look(scope, p);
      if (v === undefined) missing.add(p);
      return typeof v === 'function' || v == null ? '' : esc(v);
    });

// Find the matching close tag for a control element starting at `start`.
const matchClose = (html, tag, start) => {
  const re = new RegExp(`<${tag}[\\s>]|</${tag}>`, 'g');
  re.lastIndex = start + 1;
  let depth = 1, m;
  while ((m = re.exec(html))) {
    if (m[0].startsWith('</')) depth--;
    else depth++;
    if (depth === 0) return m.index;
  }
  throw new Error(`unclosed <${tag}> at ${start}`);
};

const attrs = (openTag) => {
  const out = {};
  openTag.replace(/([\w:-]+)="([^"]*)"/g, (_, k, v) => (out[k] = v));
  return out;
};

const renderTpl = (html, scope, ctx) => {
  let out = '';
  let i = 0;
  const re = /<(sc-if|sc-for|dc-import)[\s>]/g;
  while (true) {
    re.lastIndex = i;
    const m = re.exec(html);
    if (!m) { out += fillSegment(html.slice(i), scope, ctx.missing); break; }
    out += fillSegment(html.slice(i, m.index), scope, ctx.missing);
    const tag = m[1];
    const openEnd = html.indexOf('>', m.index) + 1;
    const a = attrs(html.slice(m.index, openEnd));
    const close = matchClose(html, tag, m.index);
    const inner = html.slice(openEnd, close);
    i = close + `</${tag}>`.length;
    const hole = (v) => { const mm = /^\{\{\s*(.+?)\s*\}\}$/.exec(v || ''); return mm ? look(scope, mm[1]) : v; };
    if (tag === 'sc-if') {
      if (hole(a.value)) out += renderTpl(inner, scope, ctx);
    } else if (tag === 'sc-for') {
      const list = hole(a.list);
      if (!Array.isArray(list)) { ctx.missing.add('sc-for list ' + a.list); continue; }
      list.forEach((item, k) => (out += renderTpl(inner, { ...scope, [a.as]: item, $index: k }, ctx)));
    } else {
      const name = a.name;
      const props = {};
      for (const [k, v] of Object.entries(a)) {
        if (k === 'name' || k.startsWith('hint-')) continue;
        props[k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = hole(v);
      }
      const f = join(ctx.dir, name + '.dc.html');
      if (!existsSync(f)) { ctx.missing.add('dc-import ' + name); continue; }
      out += renderFile(f, { props }, ctx).html;
    }
  }
  return out;
};

export const renderFile = (path, opts = {}, parentCtx) => {
  const { body, helmet, js } = parseFile(path);
  const Component = new Function('DCLogic', js + '\nreturn Component;')(DCLogic);
  const comp = new Component(opts.props || {});
  if (opts.state) Object.assign(comp.state, opts.state);
  const vals = comp.renderVals();
  const ctx = parentCtx || { dir: dirname(path), missing: new Set(), helmets: [] };
  ctx.helmets.push(helmet);
  const html = renderTpl(body, vals, ctx);
  return { html, ctx };
};

if (process.argv[1] && process.argv[1].endsWith('render2.mjs')) {
  const [, , inPath, outPath, optJson] = process.argv;
  const { html, ctx } = renderFile(inPath, JSON.parse(optJson || '{}'));
  writeFileSync(outPath, `<!doctype html><meta charset="utf-8">${ctx.helmets.join('\n')}<body style="margin:0">${html}</body>`);
  if (ctx.missing.size) console.log('UNRESOLVED:', [...ctx.missing].join(' | '));
  else console.log('ok');
}
