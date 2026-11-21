import { beforeAll, describe, expect, it, vi } from 'vitest';

beforeAll(() => {
  const ctx = {
    fillStyle: '',
    fillRect() {},
    beginPath() {},
    arc() {},
    fill() {},
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});

vi.mock('../render/Smoke', () => ({
  PipeSmoke: class {
    emitter = { scale: { setScalar() {} }, position: { set() {} } };
    particles = {};
    update() {}
  },
}));

vi.mock('./ModelLandmark', () => ({
  modelLandmark: () => ({ object: { position: { set() {} }, rotation: { set() {}, y: 0 } } }),
}));

import { Vector3 } from 'three';
import { CARRIAGE, Carriage } from './Carriage';

describe('Carriage.drive steering', () => {
  it('positive turn increases heading (D steers right on screen)', () => {
    const c = CARRIAGE;
    c.heading = 0;
    c.speed = 0;
    c.drive(1, 0, 0.5);
    expect(c.speed).toBeGreaterThan(0);
    const before = c.heading;
    c.drive(1, 1, 0.5);
    expect(c.heading).toBeGreaterThan(before);
  });

  it('negative turn decreases heading (A steers left on screen)', () => {
    const c = CARRIAGE;
    c.heading = 0;
    c.speed = 3;
    const before = c.heading;
    c.drive(1, -1, 0.5);
    expect(c.heading).toBeLessThan(before);
  });
});

describe('the carriage for two (the playtest of 2026-11-21: "one driver and one passenger ... we drive separate carts")', () => {
  const fresh = () => { const c = new Carriage(); c.pos.set(1000, 24, 0); c.heading = 0; return c; };
  const benchOf = (c: Carriage) => c.bench(new Vector3());

  it('a friend driving moves this screen\'s carriage too: it stands where their seat on the bench says', () => {
    const them = fresh(); them.pos.set(1010, 24, 5); them.heading = 1.2;
    const b = benchOf(them);
    const mine = fresh();
    mine.share({ slot: 1, x: b.x, y: b.y, z: b.z, yaw: 1.2 }, 0, 0.1);
    expect(mine.pos.distanceTo(them.pos)).toBeLessThan(1e-6);
    expect(mine.heading).toBeCloseTo(1.2);
    expect(mine.reinsLabel()).toBe('Ride along');
  });

  it('riding along: a seat on the bench beside the driver; Space or the reins climb down', () => {
    const c = fresh();
    const b = benchOf(c);
    c.share({ slot: 1, x: b.x, y: b.y, z: b.z, yaw: 0 }, 0, 0.1);
    c.reinsAct();
    expect(c.riding).toBe(true);
    expect(c.driving).toBe(false);
    expect(c.aboard).toBe(true);
    const s = c.seat(new Vector3());
    expect(s.distanceTo(b)).toBeGreaterThan(0.4);
    expect(s.distanceTo(b)).toBeLessThan(0.9);
    expect(s.y).toBeCloseTo(b.y);
    expect(c.reinsLabel()).toBe('Climb down from the carriage');
    c.reinsAct();
    expect(c.aboard).toBe(false);
  });

  it('both took the reins at once: the lower slot drives, the other is seated beside them', () => {
    const c = fresh();
    c.reinsAct();
    expect(c.driving).toBe(true);
    const b = benchOf(c);
    c.share({ slot: 0, x: b.x, y: b.y, z: b.z, yaw: 0 }, 2, 0.1);
    expect(c.driving).toBe(false);
    expect(c.riding).toBe(true);
    const d = fresh();
    d.reinsAct();
    d.share({ slot: 3, x: 1050, y: 24, z: 50, yaw: 2 }, 1, 0.1);
    expect(d.driving).toBe(true);
    expect(d.pos.x).toBe(1000);
  });

  it('the driver gone: the carriage stands where it was, and whoever sits on it can take the reins', () => {
    const c = fresh();
    const b = benchOf(c);
    c.share({ slot: 1, x: b.x, y: b.y, z: b.z, yaw: 0 }, 0, 0.1);
    c.reinsAct();
    c.share(null, 0, 0.1);
    expect(c.speed).toBe(0);
    expect(c.reinsLabel()).toBe('Take the reins');
    c.reinsAct();
    expect(c.driving).toBe(true);
    expect(c.riding).toBe(false);
  });
});
