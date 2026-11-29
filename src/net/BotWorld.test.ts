import { describe, expect, it } from 'vitest';
import { BotWorld } from './Multiplayer';

// The playtest of 2026-11-28: the co-op bots walked backwards round the host. A bot faces where it moves, and sends
// that velocity, so the remote rig plays the walk the right way round (and its idle fidget when it stands).
const host = () => ({ pos: { x: 10, y: 2, z: -5 } }) as never;
const net = () => ({ versus: false, down() {}, hit() {}, cast() {}, pvp() {} }) as never;

describe('BotWorld', () => {
  it('faces the way it moves (forward = (cos yaw, sin yaw)) and sends that velocity', () => {
    for (const i of [0, 1, 2]) {
      const w = new BotWorld(host(), i);
      const n = net();
      for (let k = 0; k < 120; k++) w.step(1 / 60, n);
      for (let k = 0; k < 30; k++) {
        w.step(1 / 60, n);
        const p = w.pose();
        const sp = Math.hypot(p.vx, p.vz);
        expect(sp).toBeGreaterThan(0.3);
        const dot = (Math.cos(p.yaw) * p.vx + Math.sin(p.yaw) * p.vz) / sp;
        expect(dot).toBeGreaterThan(0.9);
      }
    }
  });

  it('stands still on a held spot, facing the held way, with no velocity (idle fidgets play)', () => {
    const w = new BotWorld(host(), 1);
    w.hold(12, -3, 1.2);
    const n = net();
    for (let k = 0; k < 240; k++) w.step(1 / 60, n);
    const p = w.pose();
    expect(Math.hypot(p.x - 12, p.z + 3)).toBeLessThan(0.05);
    expect(Math.hypot(p.vx, p.vz)).toBe(0);
    expect(p.yaw).toBeCloseTo(1.2);
    w.hold(null);
    for (let k = 0; k < 60; k++) w.step(1 / 60, n);
    expect(Math.hypot(w.pose().vx, w.pose().vz)).toBeGreaterThan(0.3);
  });
});
