// Visual audit: things a person would call "broken layout" — page scrolls sideways, an element sticks
// out of the viewport, or text spills out of its card / line. Returns a list of short findings.
export async function visualAudit(page) {
  return page.evaluate(() => {
    const findings = [];
    const vw = document.documentElement.clientWidth;
    const sideways = document.documentElement.scrollWidth - vw;
    if (sideways > 1) findings.push(`halaman bisa digeser ke samping ${sideways}px`);

    const describe = (el) => {
      const label = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${label ? ` "${label}"` : ''}`;
    };
    const hidden = (el) => {
      if (el.closest('[aria-hidden="true"], .sr-only, [hidden], dialog:not([open])')) return true;
      const s = getComputedStyle(el);
      return s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0;
    };
    // Inside a horizontal scroller (tables, chip rows) overflow is intended
    const inScroller = (el) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth) return true;
        if (s.position === 'fixed' && p.getBoundingClientRect().width > vw) return true;
      }
      return false;
    };

    // Duplicate ids break label/aria links (a label "for" points at the first element only)
    const ids = new Map();
    for (const el of document.querySelectorAll('[id]')) ids.set(el.id, (ids.get(el.id) || 0) + 1);
    const dup = [...ids].filter(([, n]) => n > 1).map(([id]) => id);
    if (dup.length) findings.push(`id ganda: ${dup.slice(0, 5).join(', ')}`);

    const seen = new Set();
    const nodes = document.querySelectorAll('main *, header *, footer *, [role=dialog] *, [role=alertdialog] *');
    for (const el of nodes) {
      if (findings.length > 12) break;
      if (hidden(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // Sticks out of the viewport horizontally
      if ((r.right > vw + 2 || r.left < -2) && !inScroller(el)) {
        const key = 'vp:' + describe(el);
        if (!seen.has(key) && getComputedStyle(el).position !== 'fixed') { seen.add(key); findings.push(`${describe(el)} keluar dari layar (${Math.round(r.left)}–${Math.round(r.right)}px)`); }
        continue;
      }
      // Text spilling out of its own box (no ellipsis / clamp / scroll)
      if (el.children.length === 0 && el.textContent.trim().length > 2) {
        const s = getComputedStyle(el);
        const clipped = s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none' || /(auto|scroll|hidden|clip)/.test(s.overflowX + s.overflowY);
        if (!clipped && el.scrollWidth > el.clientWidth + 2 && s.display !== 'inline') {
          const key = 'txt:' + describe(el);
          if (!seen.has(key) && !inScroller(el)) { seen.add(key); findings.push(`teks ${describe(el)} meluber dari kotaknya (${el.scrollWidth}>${el.clientWidth}px)`); }
        }
      }
    }
    return findings;
  });
}
