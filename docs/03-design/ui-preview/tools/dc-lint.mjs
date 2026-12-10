// Lints .dc.html artboards for the rules that fail silently in the Design canvas runtime.
// usage: node dc-lint.mjs <file.dc.html> [more files…]   (exit code 1 if any error)
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { renderFile } from './render2.mjs';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
let failed = false;

for (const file of process.argv.slice(2)) {
  const src = readFileSync(file, 'utf8');
  const errs = [], warns = [];
  if (!src.includes('<script src="./support.js"></script>')) errs.push('missing exact <script src="./support.js"></script> head line');
  if (!/<x-dc>[\s\S]*<\/x-dc>/.test(src)) errs.push('missing <x-dc>…</x-dc>');
  if (!/<script type="text\/x-dc" data-dc-script/.test(src)) errs.push('missing <script type="text/x-dc" data-dc-script>');
  if (!/class Component extends DCLogic/.test(src)) errs.push('missing class Component extends DCLogic');
  if (!/<title>[^<]+<\/title>/.test(src)) warns.push('no <title>');

  // data-props JSON
  const dp = src.match(/data-props='([^']*)'/);
  if (dp) {
    try { JSON.parse(dp[1].replace(/&#39;/g, "'").replace(/&amp;/g, '&')); } catch (e) { errs.push('data-props is not valid JSON: ' + e.message); }
  } else warns.push('no data-props ($preview)');

  const xs = src.indexOf('<x-dc>'), xe = src.lastIndexOf('</x-dc>');
  const body = src.slice(xs, xe);

  // holes must be dotted lookups or literals
  for (const m of body.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)) {
    const p = m[1];
    if (!/^([\w$]+(\.[\w$]+)*|true|false|null|-?\d+(\.\d+)?)$/.test(p)) errs.push(`hole is not a dotted lookup: {{ ${p} }}`);
  }
  // control attrs
  for (const m of body.matchAll(/<sc-for\b[^>]*>/g)) if (!/hint-placeholder-count=/.test(m[0])) warns.push('sc-for without hint-placeholder-count');
  for (const m of body.matchAll(/<sc-if\b[^>]*>/g)) if (!/hint-placeholder-val=/.test(m[0])) warns.push('sc-if without hint-placeholder-val');
  for (const m of body.matchAll(/<dc-import\b[^>]*>/g)) if (!/hint-size=/.test(m[0])) warns.push('dc-import without hint-size');

  // tag balance (ignoring void elements), self-closing tags, button inside a
  const stack = [];
  const tagRe = /<\/?([a-zA-Z][\w-]*)\b([^>]*?)(\/?)>/g;
  let m;
  const html = body.replace(/<!--[\s\S]*?-->/g, '').replace(/<style>[\s\S]*?<\/style>/g, '');
  while ((m = tagRe.exec(html))) {
    const [all, name, , selfClose] = m;
    const lname = name.toLowerCase();
    if (all.startsWith('</')) {
      if (VOID.has(lname)) continue;
      const top = stack.pop();
      if (top !== lname) { errs.push(`tag mismatch: </${lname}> closes <${top}> (near "${html.slice(Math.max(0, m.index - 60), m.index + 20).replace(/\s+/g, ' ')}")`); break; }
    } else if (selfClose === '/' || all.endsWith('/>')) {
      if (!VOID.has(lname)) errs.push(`self-closing non-void <${lname} …/>`);
    } else if (!VOID.has(lname)) {
      if (lname === 'button' && stack.includes('a')) errs.push('<button> inside <a> (swallows the link click)');
      if (lname === 'a' && stack.includes('a')) errs.push('<a> inside <a>');
      if (['sc-for', 'sc-if', 'dc-import'].includes(lname) && stack.includes('select')) errs.push('<' + lname + '> inside <select> (the HTML parser drops it)');
      if (['sc-for', 'sc-if', 'dc-import'].includes(lname)) {
        const tctx = [...stack].reverse().find((t) => ['table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption'].includes(t));
        if (tctx && !['td', 'th', 'caption'].includes(tctx)) errs.push('<' + lname + '> directly inside <' + tctx + '> (the HTML parser moves it out of the table)');
      }
      if (['div', 'span', 'section', 'a', 'button', 'p'].includes(lname)) {
        const tctx = [...stack].reverse().find((t) => ['table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption'].includes(t));
        if (tctx && !['td', 'th', 'caption'].includes(tctx)) errs.push('<' + lname + '> directly inside <' + tctx + '>');
      }
      stack.push(lname);
    }
  }
  if (stack.length > 1) errs.push('unclosed tags: ' + stack.join(' > '));
  for (const m2 of html.matchAll(/<[a-z][\w-]*\s[^>]*?\s([\w-]+)=([^"'\s>]+)/g)) errs.push(`unquoted attribute ${m2[1]}=${m2[2]}`);
  if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(body)) warns.push('emoji in markup (house rule: none)');
  if (/onclick=/.test(body)) errs.push('lowercase onclick (use onClick="{{ fn }}")');
  if (/<(iframe|object|embed)\b/.test(body)) errs.push('iframe/object/embed not allowed');
  if (/innerHTML|appendChild|document\.createElement/.test(src.slice(xe))) errs.push('script builds DOM (not allowed)');

  // run renderVals and check that every hole resolves
  try {
    const { ctx } = renderFile(file, {});
    for (const p of ctx.missing) warns.push('unresolved: ' + p);
  } catch (e) {
    errs.push('render failed: ' + e.message);
  }

  if (errs.length) failed = true;
  console.log(`${errs.length ? 'FAIL' : 'ok  '} ${basename(file)}${errs.length ? '\n  E ' + errs.join('\n  E ') : ''}${warns.length ? '\n  W ' + [...new Set(warns)].join('\n  W ') : ''}`);
}
process.exit(failed ? 1 : 0);
