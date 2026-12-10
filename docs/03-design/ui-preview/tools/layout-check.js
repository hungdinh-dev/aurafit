// Paste into javascript_tool on a gallery page. Reports, per iframe: text overflowing its box,
// elements extending past the artboard root, and small touch targets (<44px on phone frames).
(() => {
  const out = [];
  for (const fr of document.querySelectorAll('iframe')) {
    const d = fr.contentDocument;
    if (!d || !d.body) { out.push(fr.dataset.name + ': not loaded'); continue; }
    const rootEl = d.body.firstElementChild;
    if (!rootEl) continue;
    const R = rootEl.getBoundingClientRect();
    const phone = R.width <= 430;
    const issues = [];
    const desc = (el) => (el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').join('.') : '') + ' "' + (el.textContent || '').trim().slice(0, 40) + '"');
    for (const el of d.body.querySelectorAll('*')) {
      const cs = d.defaultView.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // inside a scroller? skip bounds check
      let p = el.parentElement, inScroll = false;
      while (p && p !== rootEl) { const pc = d.defaultView.getComputedStyle(p); if (/(auto|scroll)/.test(pc.overflowY + pc.overflowX)) { inScroll = true; break; } p = p.parentElement; }
      if (!inScroll && (r.right > R.right + 1 || r.left < R.left - 1 || (r.bottom > R.bottom + 1 && R.height > 0 && rootEl.style.overflow === 'hidden')))
        issues.push('OUT ' + desc(el) + ` [${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}]`);
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (hasText && (el.scrollWidth > el.clientWidth + 1) && cs.overflowX !== 'visible' && cs.whiteSpace === 'nowrap' && cs.textOverflow !== 'ellipsis')
        issues.push('CLIP ' + desc(el));
      if (hasText && el.scrollWidth > el.clientWidth + 2 && cs.overflow === 'visible' && el.clientWidth > 0 && cs.display !== 'inline')
        issues.push('OVERFLOW ' + desc(el) + ` (${el.scrollWidth}>${el.clientWidth})`);
      if (phone && (el.tagName === 'BUTTON' || el.tagName === 'A') && (r.height < 43.5 || r.width < 43.5))
        issues.push('SMALL ' + desc(el) + ` ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    // root content taller than root (clipped)
    if (rootEl.scrollHeight > rootEl.clientHeight + 1 && getComputedStyle(rootEl).overflow === 'hidden') issues.push(`ROOT clipped: content ${rootEl.scrollHeight} > ${rootEl.clientHeight}`);
    out.push(fr.dataset.name + (issues.length ? ':\n  ' + [...new Set(issues)].slice(0, 25).join('\n  ') : ': ok') + `  [root ${Math.round(R.width)}x${Math.round(R.height)}, content h ${rootEl.scrollHeight}]`);
  }
  return out.join('\n');
})()
