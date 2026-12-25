import { describe, expect, it } from 'vitest';

describe('spellRange (review 2026-11-16: the ring shows where the spell lands)', () => {
  it('Earthsplitter leaps at most LEAP_RANGE; the rest reach AIM_RANGE', async () => {
    const { spellRange, AIM_RANGE, LEAP_RANGE } = await import('./Aim');
    expect(LEAP_RANGE).toBe(12);
    expect(spellRange('earthsplitter')).toBe(LEAP_RANGE);
    expect(spellRange('fireball')).toBe(AIM_RANGE);
  });
  it('round 11: Worldbreaker and Convergence always run their whole lane (26 m, 60 m), so the preview shows all of it', async () => {
    const { spellRange, aimShape } = await import('./Aim');
    expect(spellRange('worldbreak')).toBe(26);
    expect(spellRange('convergence')).toBe(60);
    expect(aimShape('worldbreak', 6)).toEqual({ kind: 'lane', length: 26, width: 12, full: true });
    expect(aimShape('convergence', 4)).toEqual({ kind: 'lane', length: 60, width: 8, full: true });
    // (The older lanes still end where they are aimed; Hollow's is untouched.)
    expect(aimShape('hollow', 1.7)).toEqual({ kind: 'lane', length: 40, width: 3.4 });
    expect(spellRange('hollow')).toBe(25);
  });
});

describe('SpellBuffer (review 2026-11-16)', () => {
  it('a spell cast mid-swing waits up to 0.6 s for the hero to be free, then is dropped', async () => {
    const { SpellBuffer } = await import('./Aim');
    const b = new SpellBuffer();
    b.push(2);
    expect(b.peek(0.2)).toBe(2);
    expect(b.peek(0.2)).toBe(2);
    b.done();
    expect(b.peek(0.1)).toBeNull();
    b.push(3);
    expect(b.peek(0.5)).toBe(3);
    expect(b.peek(0.2)).toBeNull();
  });
});

describe('aimed attacks (playtest 2026-11-20: strikes go where the camera looks, not at the nearest mob)', () => {
  it('aimYaw faces the camera look on the ground, or the Tab lock while one is live', async () => {
    const { aimYaw } = await import('./Aim');
    const me = { x: 0, z: 0 };
    expect(aimYaw(me, { x: 0, y: -0.3, z: 1 }, null)).toBeCloseTo(Math.PI / 2);
    expect(aimYaw(me, { x: -1, y: 0, z: 0 }, null)).toBeCloseTo(Math.PI);
    expect(aimYaw(me, { x: 0, y: 0, z: 1 }, { x: 5, z: 0 })).toBeCloseTo(0);
  });

  it('aimYaw looking straight down keeps the yaw it is given', async () => {
    const { aimYaw } = await import('./Aim');
    expect(aimYaw({ x: 0, z: 0 }, { x: 0, y: -1, z: 0 }, null, 1.2)).toBeCloseTo(1.2);
  });

  it('rayTarget stops at the first body on the ray, else the ground, else the far end', async () => {
    const { rayTarget } = await import('./Aim');
    const flat = () => 0;
    const o = { x: 0, y: 2, z: 0 }, d = { x: 1, y: 0, z: 0 };
    // A body 10 m down the ray, one off to the side, one nearer but behind.
    const bodies = [{ x: 10, y: 1, z: 0.3, r: 0.6, h: 2 }, { x: 5, y: 1, z: 4, r: 0.6, h: 2 }, { x: -3, y: 1, z: 0, r: 0.6, h: 2 }];
    const hit = rayTarget(o, d, bodies, flat, 80);
    expect(hit.x).toBeGreaterThan(9); expect(hit.x).toBeLessThan(10.5);
    // Nothing on it: a level ray runs out to the far end.
    const far = rayTarget(o, d, [], flat, 80);
    expect(far.x).toBeCloseTo(80, 0);
    // Looking down: the ground.
    const g = rayTarget(o, { x: 1, y: -0.5, z: 0 }, [], flat, 80);
    expect(g.x).toBeGreaterThan(3); expect(g.x).toBeLessThan(4.6); expect(g.y).toBeCloseTo(0);
  });
});

describe('nearRay: what a homing volley marks when aimed (review 2026-11-20)', () => {
  it('takes bodies inside the crosshair cone, nearest the line first; none behind or wide', async () => {
    const { nearRay } = await import('./Aim');
    const me = { x: 0, z: 0 };
    const look = { x: 1, y: 0, z: 0 };
    const list = [{ id: 1, x: 10, z: 0.5 }, { id: 2, x: 8, z: 3 }, { id: 3, x: -6, z: 0 }, { id: 4, x: 5, z: 9 }];
    expect(nearRay(me, look, list, 30, 0.4).map((b) => b.id)).toEqual([1, 2]);
    expect(nearRay(me, look, list, 9, 0.4).map((b) => b.id)).toEqual([2]);
  });
});
