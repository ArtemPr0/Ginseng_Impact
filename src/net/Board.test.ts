import { describe, expect, it } from 'vitest';
import { Board, BOARD_MAX, type BoardEntry } from './Board';

class Mem { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, v); } }
const entry = (id: string, o: Partial<BoardEntry> = {}): BoardEntry => ({ id, name: id, rank: 1, tier: 'Moth', wins: 0, rounds: 0, kills: 0, matches: 0, seen: 1, ...o });

describe('the leaderboard: you and everyone you have played with (playtest 2026-11-20)', () => {
  it('gives this player a lasting id and keeps their own line', () => {
    const s = new Mem();
    const a = new Board(s);
    const id = a.me.id;
    expect(id.length).toBeGreaterThan(8);
    a.recordMatch({ name: 'Mira', rank: 3, tier: 'Moth', won: true, rounds: 3, kills: 4 }, 100);
    const b = new Board(s);
    expect(b.me.id).toBe(id);
    expect(b.me).toMatchObject({ name: 'Mira', wins: 1, rounds: 3, kills: 4, matches: 1, rank: 3 });
  });

  it('merges what friends bring: the newest line about each player wins', () => {
    const b = new Board(new Mem());
    b.merge([entry('p1', { wins: 2, seen: 10 }), entry('p2', { wins: 1, seen: 5 })]);
    b.merge([entry('p1', { wins: 1, seen: 3 }), entry('p2', { wins: 4, seen: 9 })]);
    expect(b.get('p1')?.wins).toBe(2);
    expect(b.get('p2')?.wins).toBe(4);
  });

  it('nobody else can write this player\'s own line', () => {
    const b = new Board(new Mem());
    b.recordMatch({ name: 'Me', rank: 2, tier: 'Moth', won: false, rounds: 1, kills: 1 }, 50);
    b.merge([entry(b.me.id, { wins: 99, seen: 1e12 })]);
    expect(b.me.wins).toBe(0);
  });

  it('ranks by arena rank, then wins, then kills; keeps at most BOARD_MAX, dropping the longest unseen', () => {
    const b = new Board(new Mem());
    b.merge([entry('a', { rank: 5, wins: 1 }), entry('b', { rank: 5, wins: 3 }), entry('c', { rank: 9 })]);
    expect(b.top(3).map((e) => e.id)).toEqual(['c', 'b', 'a']);
    b.merge(Array.from({ length: BOARD_MAX + 20 }, (_v, i) => entry(`x${i}`, { seen: 100 + i })));
    expect(b.size).toBeLessThanOrEqual(BOARD_MAX);
    expect(b.get(b.me.id)).toBeTruthy();
    expect(b.get('x0')).toBeUndefined();
  });

  it('ignores junk in what it is sent (names cut short, numbers made numbers)', () => {
    const b = new Board(new Mem());
    b.merge([{ id: 'z', name: 'A'.repeat(80), rank: 'x', wins: -3 } as unknown as BoardEntry, null as unknown as BoardEntry]);
    const z = b.get('z')!;
    expect(z.name.length).toBeLessThanOrEqual(16);
    expect(z.rank).toBe(1);
    expect(z.wins).toBe(0);
  });
});

describe('forged lines (review 2026-11-22: one player could overwrite another\'s line for good)', () => {
  const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
  const line = (id: string, rank: number, seen: number) => ({ id, name: id, rank, tier: '', wins: 0, rounds: 0, kills: 0, matches: 0, seen });
  it('a line dated in the future counts as now: the owner\'s next update still wins', () => {
    const b = new Board(store());
    b.merge([line('mallory', 1, 1), line('alice', 99, 1e15)], 1000);
    expect(b.get('alice')!.seen).toBeLessThanOrEqual(1000);
    b.merge([line('alice', 5, 2000)], 2000);
    expect(b.get('alice')!.rank).toBe(5);
  });
  it('a player\'s own line, heard from them, is never overwritten by someone relaying it', () => {
    const b = new Board(store());
    b.merge([line('alice', 5, 1000)], 1000);
    b.merge([line('mallory', 1, 1000), line('alice', 99, 1500)], 1500);
    expect(b.get('alice')!.rank).toBe(5);
  });
});
