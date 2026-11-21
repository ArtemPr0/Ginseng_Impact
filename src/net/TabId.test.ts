import { describe, expect, it } from 'vitest';
import { tabId } from './TabId';

function store() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); },
  };
}
/** A page's leaving (pagehide), run by hand. */
function page() {
  const fns: Array<() => void> = [];
  return { onHide: (f: () => void) => fns.push(f), hide: () => { for (const f of fns) f(); } };
}

describe('tabId: who comes back into a room (2026-11-21: a refresh took a second slot)', () => {
  it('is the same for the same tab after a refresh (its session storage)', () => {
    const s = store(), p = page();
    const a = tabId(s, p.onHide);
    p.hide();
    expect(tabId(s, page().onHide)).toBe(a);
  });
  it('a duplicated tab (its session storage copied while the first is open) is another player (the review of 2026-11-21)', () => {
    const s = store();
    const a = tabId(s, page().onHide);
    const copy = store();
    for (const [k, v] of s.m) copy.m.set(k, v);
    expect(tabId(copy, page().onHide)).not.toBe(a);
  });
  it('differs between two tabs of one browser, so two friends testing side by side never kick each other', () => {
    expect(tabId(store())).not.toBe(tabId(store()));
  });
  it('still gives an id with no storage (a private window that throws)', () => {
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(tabId(broken)).toMatch(/^[a-z0-9]{8,}$/);
  });
});
