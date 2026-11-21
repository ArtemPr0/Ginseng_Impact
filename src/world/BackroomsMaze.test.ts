import { describe, expect, it } from 'vitest';
import { CELL, cellAt, HALLS_SEED, maze, N, openings, route, wrapShift } from './BackroomsMaze';

describe('the Endless Halls\' maze (the playtest of 2026-11-21: "a random labyrinth that makes no sense")', () => {
  it('is the same for the same seed on every screen, and differs for another', () => {
    expect(maze(7)).toEqual(maze(7));
    expect(maze(7)).not.toEqual(maze(8));
  });
  it('every cell has a way out, and the EXIT can be reached from where you come in', () => {
    const m = maze(7);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) expect(openings(m, i, j).length, `${i},${j}`).toBeGreaterThan(0);
    expect(route(m, m.special.entry, m.special.exit).length).toBeGreaterThan(2);
  });
  it('holds each of the seven rooms from the references, each in its own cell, none at the way in', () => {
    const m = maze(7);
    const keys = ['pool', 'flooded', 'dark', 'graffiti', 'store', 'exit', 'slanted'] as const;
    const cells = keys.map((k) => m.special[k].join(','));
    expect(new Set([...cells, m.special.entry.join(',')]).size).toBe(8);
  });
  it('the dark room\'s arrow points along the way to the EXIT', () => {
    const m = maze(7);
    const r = route(m, m.special.dark, m.special.exit);
    expect(m.arrow).toEqual([r[1][0] - r[0][0], r[1][1] - r[0][1]].map((d) => (Math.abs(d) > 1 ? -Math.sign(d) : d)));
  });
  it('its edges wrap round: past the last row is the first (corridors that loop back on themselves)', () => {
    const m = maze(7);
    const ways = openings(m, N - 1, 0);
    // (Every opening leads to a real cell on the torus.)
    for (const [di, dj] of ways) { const c = cellAt(m, N - 1 + di, dj); expect(c).toBeTruthy(); }
  });
  it('a walk past an edge moves the hero and the camera by the same whole span, so the view does not jump', () => {
    const span = N * CELL;
    expect(wrapShift(span + 0.5, 3)).toEqual([-span, 0]);
    expect(wrapShift(-0.2, span - 1)).toEqual([span, 0]);
    expect(wrapShift(10, span + 2)).toEqual([0, -span]);
    expect(wrapShift(10, 10)).toEqual([0, 0]);
  });
  it('the halls that ship (HALLS_SEED): the EXIT reached from the way in, and every room\'s dressing against a wall', () => {
    const m = maze(HALLS_SEED);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) expect(openings(m, i, j).length, `${i},${j}`).toBeGreaterThan(0);
    expect(route(m, m.special.entry, m.special.exit).length).toBeGreaterThan(2);
    const open = (k: keyof typeof m.special) => openings(m, m.special[k][0], m.special[k][1]).map((o) => o.join(','));
    // world/Backrooms.ts: the EXIT door stands on the cell's north side; NO WAY OUT on the graffiti room's south wall,
    // KEEP WALKING on its west wall.
    expect(open('exit')).not.toContain('0,-1');
    expect(open('graffiti')).not.toContain('0,1');
    expect(open('graffiti')).not.toContain('-1,0');
    const r = route(m, m.special.dark, m.special.exit);
    expect(m.arrow).toEqual([r[1][0] - r[0][0], r[1][1] - r[0][1]].map((d) => (Math.abs(d) > 1 ? -Math.sign(d) : d)));
  });
});
