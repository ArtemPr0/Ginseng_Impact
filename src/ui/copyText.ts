/**
 * Copies text to the clipboard from a click (the playtest of 2026-11-20: "COPIED" showed, but nothing was copied). In
 * the itch.io frame the clipboard API is refused (no clipboard-write permission), so the old way goes first, inside
 * the click: a hidden textarea, selected, and the copy command. The API is tried too where it exists. Returns whether
 * the copy command took it; when false, the page shows the text to copy by hand.
 */
export function copyText(text: string, doc: Document = document, nav: Navigator = navigator): boolean {
  let ok = false;
  try {
    const t = doc.createElement('textarea');
    t.value = text;
    t.setAttribute('readonly', '');
    Object.assign(t.style, { position: 'fixed', top: '0', left: '0', opacity: '0', pointerEvents: 'none' });
    doc.body.appendChild(t);
    t.focus();
    t.select();
    ok = doc.execCommand('copy');
    t.remove();
  } catch { ok = false; }
  try { void nav.clipboard?.writeText(text).catch(() => {}); } catch { /* no API */ }
  return ok;
}
