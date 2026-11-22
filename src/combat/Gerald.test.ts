import { describe, expect, it } from 'vitest';
import { bossPhase, HOLD, holdAt, RESCUE_HITS, Seize, throwDir } from './Gerald';

describe('Big Gerald reborn (round 2 of the co-op playtest, 2026-11-21)', () => {
  it('fights in three phases by his health: slams, then ink and the floor, then enraged', () => {
    expect(bossPhase(1)).toBe(1);
    expect(bossPhase(0.7)).toBe(1);
    expect(bossPhase(0.5)).toBe(2);
    expect(bossPhase(0.2)).toBe(3);
  });
  it('a seized hero is lifted to his swing, swung round him, and the hold ends in a throw', () => {
    const g = { x: 0, y: 0, z: 0 };
    const start = { x: 8, y: 0, z: 0 };
    const a = holdAt(g, start, 0);
    expect(a.x).toBeCloseTo(8, 5);
    const b = holdAt(g, start, HOLD.lift);
    expect(b.y).toBeCloseTo(HOLD.height, 5);
    expect(Math.hypot(b.x, b.z)).toBeCloseTo(HOLD.radius, 5);
    const c = holdAt(g, start, HOLD.lift + HOLD.swing * 0.4);
    expect(Math.hypot(c.x, c.z)).toBeCloseTo(HOLD.radius, 5);
    expect(Math.abs(Math.atan2(c.z, c.x) - Math.atan2(b.z, b.x))).toBeGreaterThan(0.5);
  });
  it('the throw goes on along the swing; enraged, at the church', () => {
    const g = { x: 0, y: 0, z: 0 };
    const at = { x: 6, y: 7, z: 0 };
    const [sx, sz] = throwDir(g, at, 1, { x: 50, z: 50 });
    expect(Math.abs(sx)).toBeLessThan(0.2);
    expect(Math.abs(sz)).toBeCloseTo(1, 1);
    const [cx, cz] = throwDir(g, at, 3, { x: 6, z: 40 });
    expect(cx).toBeCloseTo(0, 5);
    expect(cz).toBeCloseTo(1, 5);
  });
  it('three blows on the arm holding someone make it let go, and the arm is stunned a while', () => {
    const s = new Seize();
    s.grab(0);
    for (let i = 1; i < RESCUE_HITS; i++) expect(s.armHit()).toBe(false);
    expect(s.armHit()).toBe(true);
    expect(s.held).toBe(false);
    expect(s.canGrab()).toBe(false);
    s.update(10);
    expect(s.canGrab()).toBe(true);
  });
});

describe('who Big Gerald can seize, and whose blows free them (the review of 2026-11-21)', async () => {
  const G = await import('./Gerald');
  const free = { seized: false, grabbed: false, downed: false, hurled: 0, flung: 0, iframes: 0 };
  it('never someone down, already held, still flying from his last throw, or rolling (i-frames)', () => {
    expect(G.canSeize(free)).toBe(true);
    for (const k of ['seized', 'grabbed', 'downed'] as const) expect(G.canSeize({ ...free, [k]: true })).toBe(false);
    for (const k of ['hurled', 'flung', 'iframes'] as const) expect(G.canSeize({ ...free, [k]: 0.5 })).toBe(false);
  });
  it('a friend he threw is safe from another seize until they have landed (THROW_GRACE after the throw)', () => {
    expect(G.allyThrowable(undefined, 10)).toBe(true);
    expect(G.allyThrowable(10, 10 + G.THROW_GRACE - 0.1)).toBe(false);
    expect(G.allyThrowable(10, 10 + G.THROW_GRACE + 0.1)).toBe(true);
  });
  it('only a blow struck near the held one counts on the arm: not a companion\'s, not a shot from afar', () => {
    const held = { x: 0, z: 0 };
    expect(G.armBlow(held, { x: 2, z: 1 }, false)).toBe(true);
    expect(G.armBlow(held, { x: 20, z: 0 }, false)).toBe(false);
    expect(G.armBlow(held, { x: 1, z: 0 }, true)).toBe(false);
  });
});

describe('a giant\'s grab (v15: never a hero watching a flashback)', async () => {
  const G = await import('./Gerald');
  it('takes a free hero, never one held, down or sheltered', () => {
    expect(G.canGrab({ grabbed: false, downed: false, sheltered: false })).toBe(true);
    for (const k of ['grabbed', 'downed', 'sheltered'] as const) expect(G.canGrab({ grabbed: false, downed: false, sheltered: false, [k]: true })).toBe(false);
  });
});

describe('Big Gerald\'s grab and ink (the playtest of 2026-11-22: tentacles and ink only)', async () => {
  const G = await import('./Gerald');
  it('from his second phase he inks whom he holds partway through the hold, then throws them', () => {
    expect(G.seizeInks(1)).toBe(false);
    expect(G.seizeInks(2)).toBe(true);
    expect(G.seizeInks(3)).toBe(true);
    expect(G.SEIZE_INK_AT).toBeGreaterThan(0);
    expect(G.SEIZE_INK_AT).toBeLessThan(G.HOLD_TIME);
  });
  it('fights with tentacles and ink only: no barrels, no whirlpool, no summons', async () => {
    const { ENEMY_DEFS } = await import('../data/enemies');
    const kinds = new Set(ENEMY_DEFS.octopus.attacks!.map((a) => a.kind));
    expect([...kinds].sort()).toEqual(['erupt', 'ink', 'seize', 'tentacle']);
    expect(ENEMY_DEFS.octopus.orbit).toBeUndefined();
  });
});
