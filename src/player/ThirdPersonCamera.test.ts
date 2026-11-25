import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ThirdPersonCamera } from './ThirdPersonCamera';

/** A camera rig over open ground far below (nothing blocks the spring arm), settled on the hero's head at `focus`. */
function rig(focus: Vector3, yaw = 0): ThirdPersonCamera {
  const tpc = new ThirdPersonCamera(new PerspectiveCamera(60, 16 / 9, 0.1, 500), { heightAt: () => -100 });
  tpc.yaw = yaw;
  tpc.snapTo(focus);
  return tpc;
}

/** Runs the rig for `seconds` at 60 frames a second, locked on to `lock`. */
function run(tpc: ThirdPersonCamera, focus: Vector3, lock: Vector3 | undefined, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) tpc.update(focus, 1 / 60, lock);
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

describe('ThirdPersonCamera lock-on', () => {
  const head = new Vector3(4, 1.6, -3);

  it('eases the yaw round until it looks over the hero at the target, whichever side it stands', () => {
    for (const [dx, dz] of [[0, -12], [12, 0], [-9, 9], [5, 14], [-14, -2]]) {
      const lock = new Vector3(head.x + dx, 1, head.z + dz);
      const tpc = rig(head, 2.4);
      run(tpc, head, lock, 3);
      // The yaw convention: atan2(-dx, -dz) faces (dx, dz) (yaw 0 looks toward -z).
      expect(wrap(tpc.yaw - Math.atan2(-dx, -dz))).toBeCloseTo(0, 3);
      const look = tpc.forward();
      const to = new Vector3(dx, 0, dz).normalize();
      expect(look.dot(to)).toBeCloseTo(1, 4);
      // Framed: the target sits on the screen's vertical middle line, in front of the camera.
      const onScreen = lock.clone().project(tpc.camera);
      expect(Math.abs(onScreen.x)).toBeLessThan(0.02);
      expect(onScreen.z).toBeLessThan(1);
      // And it is behind the hero as the camera sees them: the camera, the hero, then the target.
      expect(tpc.camera.position.distanceTo(lock)).toBeGreaterThan(tpc.camera.position.distanceTo(head));
    }
  });

  it('eases rather than snaps: one frame turns 1 - e^(-5/60) of the way', () => {
    const lock = new Vector3(head.x + 10, 1, head.z);
    const tpc = rig(head, 0);
    const want = Math.atan2(-10, 0);
    tpc.update(head, 1 / 60, lock);
    expect(tpc.yaw).toBeCloseTo(want * (1 - Math.exp(-5 / 60)), 6);
  });

  it('turns the short way round across ±π', () => {
    const tpc = rig(head, 3.0);
    // The target sits at yaw -3.0: 0.28 rad on round past π, not 6 rad back.
    const want = -3.0;
    const lock = new Vector3(head.x - Math.sin(want) * 10, 1, head.z - Math.cos(want) * 10);
    tpc.update(head, 1 / 60, lock);
    expect(tpc.yaw).toBeGreaterThan(3.0);
    run(tpc, head, lock, 3);
    expect(wrap(tpc.yaw - want)).toBeCloseTo(0, 3);
  });

  it('holds the yaw with no target, and with one closer than 1.5 m (no direction to tell)', () => {
    const tpc = rig(head, 1.1);
    run(tpc, head, undefined, 1);
    expect(tpc.yaw).toBe(1.1);
    run(tpc, head, new Vector3(head.x + 1, 0, head.z + 0.8), 1);
    expect(tpc.yaw).toBe(1.1);
  });

  it('keeps pulling back while locked: the mouse turns the rig, the lock eases it home again', () => {
    const lock = new Vector3(head.x, 1, head.z - 15);
    const tpc = rig(head, 0);
    run(tpc, head, lock, 1);
    tpc.rotate(-400, 0); // a flick of the mouse
    expect(Math.abs(wrap(tpc.yaw))).toBeGreaterThan(0.5);
    run(tpc, head, lock, 3);
    expect(wrap(tpc.yaw)).toBeCloseTo(0, 3);
  });
});

describe('the camera carried across the Endless Halls\' seam (2026-11-21)', () => {
  it('shifted with the hero by a whole span, it frames them exactly as before: no glide, no jump', () => {
    const tpc = new ThirdPersonCamera(new PerspectiveCamera(60, 16 / 9, 0.1, 500), { heightAt: () => -100 });
    const hero = new Vector3(79, 0, 5);
    for (let i = 0; i < 60; i++) tpc.update(hero, 1 / 60);
    const before = tpc.camera.position.clone().sub(hero);
    hero.x -= 80;
    tpc.shift(-80, 0);
    tpc.update(hero, 1 / 60);
    const after = tpc.camera.position.clone().sub(hero);
    expect(after.distanceTo(before)).toBeLessThan(0.05);
  });
});

describe('the camera under a ceiling (the Endless Halls, 2026-11-21)', () => {
  it('never rises through the ceiling, however steeply it looks down', () => {
    const tpc = new ThirdPersonCamera(new PerspectiveCamera(60, 16 / 9, 0.1, 500), { heightAt: () => 0, roofAt: () => 3.47 });
    tpc.pitch = 1.2;
    const hero = new Vector3(0, 1.4, 0);
    for (let i = 0; i < 120; i++) tpc.update(hero, 1 / 60);
    expect(tpc.camera.position.y).toBeLessThan(3.47 - 0.2);
  });
});

describe('the camera under a bridge or an arch (not a roof)', () => {
  it('is not pulled down to the vault: only a room\'s roof holds it', () => {
    const tpc = new ThirdPersonCamera(new PerspectiveCamera(60, 16 / 9, 0.1, 500), { heightAt: () => 0, ceilingAt: () => 2.6 } as never);
    tpc.pitch = 0.6;
    const hero = new Vector3(0, 1.4, 0);
    for (let i = 0; i < 120; i++) tpc.update(hero, 1 / 60);
    expect(tpc.camera.position.y).toBeGreaterThan(3);
  });
});

describe('the camera on a slope and round a close target (the playtest of 2026-11-25: "the camera moved strangely")', () => {
  it('rises over ground climbing behind the hero instead of diving into his head', () => {
    // The ground climbs behind the hero (yaw 0: the camera sits toward +z), 0.8 m up for each metre back.
    const slope = { heightAt: (_x: number, z: number) => Math.max(0, (z - 0.5) * 0.8) };
    const head = new Vector3(0, 1.6, 0);
    const tpc = new ThirdPersonCamera(new PerspectiveCamera(60, 16 / 9, 0.1, 500), slope);
    tpc.snapTo(head);
    run(tpc, head, undefined, 1);
    expect(tpc.camera.position.distanceTo(head)).toBeGreaterThan(3.8);
    expect(tpc.camera.position.y).toBeGreaterThan(slope.heightAt(0, tpc.camera.position.z) + 0.45);
  });

  it('a boss running past close by does not whip the camera round', () => {
    const head = new Vector3(0, 1.6, 0);
    const tpc = rig(head, 0);
    let most = 0;
    // A target 2.5 m off, crossing from one side to the other in half a second.
    for (let i = 0; i <= 30; i++) {
      const before = tpc.yaw;
      const a = -Math.PI / 2 + (Math.PI * i) / 30;
      tpc.update(head, 1 / 60, new Vector3(Math.sin(a) * 2.5, 1, -Math.cos(a) * 2.5));
      most = Math.max(most, Math.abs(wrap(tpc.yaw - before)));
    }
    expect(most).toBeLessThan(0.02);
    expect(Math.abs(wrap(tpc.yaw))).toBeLessThan(0.3);
  });
});

describe('the camera under a deck it is not on (review of 2026-11-25)', () => {
  it('stays under a bridge over the arm\'s end instead of lifting onto it', () => {
    // Open ground at 0, a deck 2 m over the camera's height whose top only counts from above it.
    const deck = { heightAt: (_x: number, _z: number, y?: number) => (y !== undefined && y >= 4.5 ? 4.5 : 0), ceilingAt: (_x: number, _z: number, y: number) => (y < 4.2 ? 4.2 : Infinity) };
    const head = new Vector3(0, 1.6, 0);
    const tpc = new ThirdPersonCamera(new PerspectiveCamera(60, 16 / 9, 0.1, 500), deck);
    tpc.snapTo(head);
    run(tpc, head, undefined, 1);
    expect(tpc.camera.position.y).toBeLessThan(4);
  });
});
