import { describe, expect, it } from 'vitest';
import { MushroomRise, RISE, shroomFit } from './MushroomRise';
import { CONTROLLER } from './CharacterController';

/** Wren standing on what grows under her (the controller does this through the collider); `vx` walks her along x. */
function run(m: MushroomRise, seconds: number, held: boolean, me: { x: number; y: number; z: number }, vx = 0, trace?: number[]) {
  for (let t = 0; t < seconds; t += 1 / 60) {
    m.update(1 / 60, held, me, () => 0);
    me.x += vx / 60;
    let g = 0;
    for (const s of m.shrooms) if (Math.hypot(me.x - s.x, me.z - s.z) < s.collider.r) g = Math.max(g, s.collider.top);
    me.y = Math.max(me.y, g);
    trace?.push(me.y);
  }
}

describe('Wren rises on mushrooms while Space is held (playtest 2026-11-18: many small ones, smooth and fast)', () => {
  it('holding: she goes up smoothly (no step over half a metre) and fast (over 4 m/s), on lots of small mushrooms', () => {
    const m = new MushroomRise();
    const me = { x: 0, y: 0, z: 0 };
    const trace: number[] = [];
    run(m, 2.2, true, me, 0, trace);
    for (let i = 1; i < trace.length; i++) expect(trace[i] - trace[i - 1]).toBeLessThan(0.5);
    expect(me.y / (2.2 - RISE.hold)).toBeGreaterThan(4);
    expect(m.shrooms.length).toBeGreaterThan(15);
  });
  it('the mushrooms come in varied sizes, all small', () => {
    const m = new MushroomRise();
    run(m, 2, true, { x: 0, y: 0, z: 0 });
    const r = m.shrooms.map((s) => s.collider.r);
    expect(Math.max(...r)).toBeLessThanOrEqual(0.85);
    expect(Math.max(...r) - Math.min(...r)).toBeGreaterThan(0.2);
  });
  it('she can hold it for longer and climb high (over 15 m), but not for ever', () => {
    const m = new MushroomRise();
    const me = { x: 0, y: 0, z: 0 };
    run(m, 4.5, true, me);
    expect(me.y).toBeGreaterThan(15);
    const top = me.y;
    run(m, 3, true, me);
    expect(me.y).toBeLessThanOrEqual(RISE.height + 0.01);
    expect(me.y - top).toBeLessThan(RISE.height);
  });
  it('rising, she runs faster than her sprint', () => {
    const m = new MushroomRise();
    const me = { x: 0, y: 0, z: 0 };
    run(m, 1, true, me);
    expect(m.rising).toBe(true);
    expect(CONTROLLER.walkSpeed * RISE.run).toBeGreaterThan(CONTROLLER.sprintSpeed);
    run(m, 0.5, false, me);
    expect(m.rising).toBe(false);
  });
  it('running while she rises, the mushrooms keep coming under her: she climbs as she goes', () => {
    const m = new MushroomRise();
    const me = { x: 0, y: 0, z: 0 };
    run(m, 2, true, me, CONTROLLER.sprintSpeed * 1.3);
    expect(me.x).toBeGreaterThan(15);
    expect(me.y).toBeGreaterThan(5);
  });
  it('a tap does nothing (that is her jump)', () => {
    const m = new MushroomRise();
    run(m, 0.1, true, { x: 0, y: 0, z: 0 });
    run(m, 1, false, { x: 0, y: 0, z: 0 });
    expect(m.shrooms.length).toBe(0);
  });
  it('they are solid while they stand, and leave (collider and all) when their time is up', () => {
    const m = new MushroomRise();
    const added: unknown[] = [];
    m.onAdd = (f) => added.push(f);
    m.onRemove = (f) => added.splice(added.indexOf(f), 1);
    const me = { x: 0, y: 0, z: 0 };
    run(m, 1, true, me);
    expect(added.length).toBe(m.shrooms.length);
    expect(added.length).toBeGreaterThan(0);
    run(m, RISE.life + 2, false, me);
    expect(m.shrooms.length).toBe(0);
    expect(added.length).toBe(0);
  });
  it('letting go and holding again on top does not climb past the cap', () => {
    const m = new MushroomRise();
    const me = { x: 0, y: 0, z: 0 };
    run(m, 6, true, me);
    run(m, 0.5, false, me);
    run(m, 2, true, me);
    expect(me.y).toBeLessThanOrEqual(RISE.height + 0.01);
  });
});

describe('shroomFit: the drawn mushroom stands on the ground, its cap at the collider top (no floating on air)', () => {
  it('a model centred on its origin is lifted so its foot is on the ground and its top at the cap', () => {
    const box = { minY: -0.95, size: { x: 1.24, y: 1.89, z: 1.26 } };
    const sh = { ground: 24, height: 6, collider: { r: 0.6 } };
    const f = shroomFit(box, sh, 1);
    const foot = f.y + box.minY * f.sy, top = foot + box.size.y * f.sy;
    expect(foot).toBeCloseTo(24, 5);
    expect(top).toBeCloseTo(30, 5);
    expect(f.sx * box.size.x).toBeCloseTo(0.6 * 2.3, 1);
  });
  it('half grown: half as tall, still on the ground', () => {
    const box = { minY: 0, size: { x: 2, y: 4, z: 2 } };
    const f = shroomFit(box, { ground: 3, height: 8, collider: { r: 0.5 } }, 0.5);
    expect(f.y).toBeCloseTo(3, 5);
    expect(f.sy * 4).toBeCloseTo(4, 5);
  });
});
