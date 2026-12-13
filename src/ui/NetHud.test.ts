import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera } from 'three';
import { NetHud } from './NetHud';

/** Just enough DOM for NetHud: elements that count how often their children are replaced. */
interface FakeEl {
  className: string; textContent: string; style: Record<string, string>; children: FakeEl[]; replaced: number;
  classList: { add(c: string): void; remove(c: string): void; toggle(c: string, on?: boolean): void; contains(c: string): boolean };
  append(...n: FakeEl[]): void; appendChild(n: FakeEl): FakeEl; replaceChildren(...n: FakeEl[]): void; addEventListener(): void;
}

function fakeEl(): FakeEl {
  const cls = new Set<string>();
  const e: FakeEl = {
    className: '', textContent: '', style: {}, children: [], replaced: 0,
    classList: {
      add: (c) => { cls.add(c); }, remove: (c) => { cls.delete(c); },
      toggle: (c, on) => { if (on ?? !cls.has(c)) cls.add(c); else cls.delete(c); }, contains: (c) => cls.has(c),
    },
    append: (...n) => { e.children.push(...n); },
    appendChild: (n) => { e.children.push(n); return n; },
    replaceChildren: (...n) => { e.children = n; e.replaced++; },
    addEventListener: () => {},
  };
  return e;
}

describe('NetHud.board (review N6, round 10)', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: fakeEl, body: fakeEl(), getElementById: () => null, pointerLockElement: null });
    vi.stubGlobal('window', { addEventListener: () => {} });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  const boardEl = (hud: NetHud): FakeEl => (hud as unknown as { boardEl: FakeEl }).boardEl;
  const head = ['PLAYER', 'K'];
  const rows = (k: number) => [{ name: 'Wren', color: 0xff0000, cells: [k] }];

  it('builds the table once while Tab is held and nothing changes, and again when a number does', () => {
    const hud = new NetHud(new PerspectiveCamera());
    for (let i = 0; i < 30; i++) hud.board(head, rows(1));
    expect(boardEl(hud).replaced).toBe(1);
    hud.board(head, rows(2));
    expect(boardEl(hud).replaced).toBe(2);
  });

  it('builds it afresh after it was hidden and shown again', () => {
    const hud = new NetHud(new PerspectiveCamera());
    hud.board(head, rows(1));
    hud.board(null);
    hud.board(head, rows(1));
    expect(boardEl(hud).replaced).toBe(2);
    expect(boardEl(hud).classList.contains('on')).toBe(true);
  });
});
