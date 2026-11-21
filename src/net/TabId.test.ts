import { describe, expect, it } from 'vitest';
import { tabId } from './TabId';

function store() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
}

describe('tabId: who comes back into a room (2026-11-21: a refresh took a second slot)', () => {
  it('is the same for the same tab after a refresh (its session storage)', () => {
    const s = store();
    expect(tabId(s)).toBe(tabId(s));
  });
  it('differs between two tabs of one browser, so two friends testing side by side never kick each other', () => {
    expect(tabId(store())).not.toBe(tabId(store()));
  });
  it('still gives an id with no storage (a private window that throws)', () => {
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(tabId(broken)).toMatch(/^[a-z0-9]{8,}$/);
  });
});
