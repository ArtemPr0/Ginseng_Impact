import { describe, expect, it } from 'vitest';
import { IceSurf, SURF } from './IceSurf';

/** Rides `seconds` with `keys`, moving the rider along the surf's heading as the controller would. */
function ride(s: IceSurf, me: { x: number; y: number; z: number }, seconds: number, keys: Partial<{ up: boolean; down: boolean; letGo: boolean; steer: { x: number; z: number } | null }> = {}, ground = 0) {
  const dt = 1 / 30;
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    s.update(dt, { up: false, down: false, letGo: false, steer: null, ...keys }, me, () => ground);
    if (s.riding) { me.x += s.dirX * SURF.speed * dt; me.z += s.dirZ * SURF.speed * dt; me.y = s.level; }
  }
}

describe('Ice Surf (DfwNbybgw7w): a ribbon of ice grows under Wren and carries him', () => {
  it('starts at his feet, heading where he faces, and lays ice behind him as he goes', () => {
    const s = new IceSurf();
    const added: unknown[] = [];
    s.onAdd = (c) => added.push(c);
    const me = { x: 0, y: 0, z: 0 };
    s.start(me, Math.PI / 2, () => 0);
    expect(s.riding).toBe(true);
    expect(s.dirX).toBeCloseTo(0, 5);
    expect(s.dirZ).toBeCloseTo(1, 5);
    ride(s, me, 1);
    expect(me.z).toBeGreaterThan(SURF.speed * 0.9);
    // A piece of ribbon every SURF.spacing metres, each solid where he rode.
    expect(s.segs.length).toBeGreaterThanOrEqual(Math.floor((SURF.speed * 0.9) / SURF.spacing));
    expect(added.length).toBe(s.segs.length);
    for (const g of s.segs) expect(Math.abs(g.x)).toBeLessThan(0.01);
  });

  it('Space climbs it into the air (the reel: curving up), C takes it down, never under the ground or past the cap', () => {
    const s = new IceSurf();
    const me = { x: 0, y: 0, z: 0 };
    s.start(me, 0, () => 0);
    ride(s, me, 1, { up: true });
    expect(s.level).toBeGreaterThan(3);
    ride(s, me, 3, { up: true });
    expect(s.level).toBeLessThanOrEqual(SURF.height + 1e-6);
    const high = s.level;
    ride(s, me, 0.5, { down: true });
    expect(s.level).toBeLessThan(high);
    ride(s, me, 1.4, { down: true });
    expect(s.level).toBeGreaterThanOrEqual(0);
    // (On the ground it is still the ride: he slides on along it.)
    expect(s.riding).toBe(true);
  });

  it('steers toward the stick, a turn at a time (a curve, not a snap)', () => {
    const s = new IceSurf();
    const me = { x: 0, y: 0, z: 0 };
    s.start(me, 0, () => 0);
    s.update(1 / 30, { up: false, down: false, letGo: false, steer: { x: 0, z: 1 } }, me, () => 0);
    const turned = Math.atan2(s.dirZ, s.dirX);
    expect(turned).toBeGreaterThan(0);
    expect(turned).toBeLessThanOrEqual(SURF.turn / 30 + 1e-6);
    ride(s, me, 2, { steer: { x: 0, z: 1 } });
    expect(Math.atan2(s.dirZ, s.dirX)).toBeCloseTo(Math.PI / 2, 2);
  });

  it('ends after SURF.time (or X), and its ice stands SURF.life then melts away, collider and all', () => {
    const s = new IceSurf();
    const removed: unknown[] = [];
    s.onRemove = (c) => removed.push(c);
    const me = { x: 0, y: 0, z: 0 };
    s.start(me, 0, () => 0);
    ride(s, me, SURF.time + 0.1);
    expect(s.riding).toBe(false);
    const laid = s.segs.length;
    expect(laid).toBeGreaterThan(0);
    ride(s, me, SURF.life + SURF.fade + 0.2);
    expect(s.segs.length).toBe(0);
    expect(removed.length).toBe(laid);
    const t = new IceSurf();
    t.start({ x: 0, y: 0, z: 0 }, 0, () => 0);
    t.update(1 / 30, { up: false, down: false, letGo: true, steer: null }, { x: 0, y: 0, z: 0 }, () => 0);
    expect(t.riding).toBe(false);
  });

  it('high over the ground the ribbon is a bridge, not a wall: what walks below passes under it', () => {
    const s = new IceSurf();
    const me = { x: 0, y: 0, z: 0 };
    s.start(me, 0, () => 0);
    ride(s, me, 2, { up: true });
    const high = s.segs[s.segs.length - 1];
    expect(high.collider.top).toBeGreaterThan(4);
    expect(high.collider.bottom).toBeGreaterThan(high.collider.top - 1);
    expect(high.collider.walk).toBe(true);
  });
});

describe("a friend's Ice Surf, drawn from their poses (co-op)", () => {
  it('lays the ribbon under where they ride, heading the way they go, never asking for colliders', () => {
    const s = new IceSurf();
    let asked = 0;
    s.onAdd = () => asked++;
    const me = { x: 0, y: 3, z: 0 };
    for (let i = 0; i < 30; i++) { me.z += 0.4; s.trace(1 / 30, me, true); }
    expect(s.segs.length).toBeGreaterThan(15);
    expect(s.segs[s.segs.length - 1].top).toBeCloseTo(3, 5);
    expect(s.dirZ).toBeCloseTo(1, 3);
    expect(asked).toBe(0);
    s.trace(1 / 30, me, false);
    expect(s.riding).toBe(false);
    for (let t = 0; t < SURF.life + SURF.fade + 0.5; t += 0.1) s.trace(0.1, me, false);
    expect(s.segs.length).toBe(0);
  });
});
