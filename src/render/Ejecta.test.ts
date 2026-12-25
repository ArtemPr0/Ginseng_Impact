import { describe, expect, it } from 'vitest';
import { Ejecta, EJECTA_LIFE, EJECTA_MAX } from './Ejecta';

describe('Ejecta (clods of earth thrown out of a fresh crater)', () => {
  it('more for a bigger, deeper hole; thrown up and out; they land and lie, then go', () => {
    const e = new Ejecta(() => 0);
    e.spawn(0, 0, 0, 1.2, 0.3);
    const small = e.sim.pieces.length;
    e.spawn(20, 0, 0, 3.5, 1.5);
    expect(e.sim.pieces.length - small).toBeGreaterThan(small);
    expect(e.sim.pieces.every((p) => p.vy > 0)).toBe(true);
    for (let t = 0; t < 4; t += 1 / 30) e.update(1 / 30);
    expect(e.sim.pieces.every((p) => p.y < 1)).toBe(true);
    for (let t = 0; t < EJECTA_LIFE + 2; t += 0.25) e.update(0.25);
    expect(e.sim.pieces.length).toBe(0);
    expect(e.group.children.length).toBe(0);
  });
  it('a spell that digs a whole trench (round 11: two dozen craters in a breath) never leaves more than EJECTA_MAX clods about; one crater alone throws what it always did', () => {
    const e = new Ejecta(() => 0);
    const thrown: number[] = [];
    for (let i = 0; i < 24; i++) { const was = e.sim.pieces.length; e.spawn(i * 2.5, 0, 0, 4, 1.6); thrown.push(e.sim.pieces.length - was); }
    expect(thrown[0]).toBe(18);
    expect(e.sim.pieces.length).toBeLessThanOrEqual(EJECTA_MAX);
    expect(e.sim.pieces.length).toBeGreaterThan(EJECTA_MAX * 0.9);
    expect(e.group.children.length).toBe(e.sim.pieces.length);
    // (Each crater a little less than the last as the field fills: not eighteen, eighteen, then none.)
    expect(thrown.filter((n) => n > 0).length).toBeGreaterThan(10);
    for (let i = 1; i < thrown.length; i++) expect(thrown[i]).toBeLessThanOrEqual(thrown[i - 1]);
    // When they have sunk away there is room again.
    for (let t = 0; t < EJECTA_LIFE * 1.2 + 4; t += 0.25) e.update(0.25);
    expect(e.sim.pieces.length).toBe(0);
    e.spawn(0, 0, 0, 4, 1.6);
    expect(e.sim.pieces.length).toBe(18);
  });
});
