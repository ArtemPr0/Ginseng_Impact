/**
 * This tab's id in a room: a refresh of the same tab comes back as the same player (its old slot, Session's hello), but
 * another tab of the same browser is another player (two friends side by side, or one testing alone). Kept in the tab's
 * session storage; a fresh one when there is none or it cannot be used.
 */
const KEY = 'ginseng.tab';

export function tabId(store: { getItem(k: string): string | null; setItem(k: string, v: string): void } | null): string {
  try {
    const had = store?.getItem(KEY);
    if (had && /^[a-z0-9]{8,32}$/.test(had)) return had;
  } catch { /* a private window: a fresh id */ }
  const id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  try { store?.setItem(KEY, id); } catch { /* not kept: a refresh is a new player */ }
  return id;
}
