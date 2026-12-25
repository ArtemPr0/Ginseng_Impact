/**
 * Enemy.script: a scene's hold on a mob (game/TypoInfect, reel Dg-6zsGzvl-: the typos that tackle, bite and hold).
 * While set the mob does not think: it stands where the scene puts it, on the ground, facing the scene's way, playing
 * the scene's clip. Hits still land. Cleared, it is its own mob again.
 */
import { describe, expect, it } from 'vitest';
import { Enemy } from './Enemy';
import { AttackTokens } from './EnemyBrain';
import { ENEMY_DEFS } from '../data/enemies';

/** A beast with nothing to load (a proxy body), on ground that is 2.5 m high east of x = 100 and flat elsewhere. */
function beast(at = { x: 0, z: 0 }): Enemy {
  const world = { heightAt: (x: number) => (x > 100 ? 2.5 : 0) };
  return new Enemy({ ...ENEMY_DEFS.beast, body: 'proxy' as const }, { ...at } as never, world as never);
}
/** A hero close enough to be attacked at once. */
const NEAR = [{ x: 1.2, y: 0, z: 0 }];

describe('Enemy.script pins a mob for a scene', () => {
  it('unscripted, a mob beside the hero winds up and strikes (the control)', () => {
    const e = beast();
    let struck = false;
    for (let i = 0; i < 120 && !struck; i++) struck = e.update(1 / 60, NEAR) !== null;
    expect(struck).toBe(true);
  });

  it('scripted: no brain, no blow; it stands where the scene puts it, facing its way', () => {
    const e = beast();
    e.script = { x: 6, z: -4, yaw: 1.2, clip: 'bite' };
    for (let i = 0; i < 180; i++) {
      expect(e.update(1 / 60, NEAR)).toBeNull();
      expect([e.pos.x, e.pos.z, e.yaw]).toEqual([6, -4, 1.2]);
      expect(e.state).toBe('idle');
      expect(e.aggro).toBe(false);
    }
    e.animate(1 / 60);
    expect([e.object.position.x, e.object.position.z]).toEqual([6, -4]);
  });

  it('follows the scene from frame to frame, on the ground wherever that is', () => {
    const e = beast();
    for (let i = 0; i <= 60; i++) {
      const x = 90 + i * 0.4;
      e.script = { x, z: 3, yaw: 0, clip: 'run' };
      e.update(1 / 60, NEAR);
      expect(e.pos.x).toBe(x);
      expect(e.pos.y).toBe(x > 100 ? 2.5 : 0);
    }
  });

  it('a knock from a hit does not carry over to its release', () => {
    const e = beast();
    e.script = { x: 6, z: -4, yaw: 0, clip: 'grab' };
    e.update(1 / 60, NEAR);
    e.takeDamage(10, { x: 1, z: 0 }, 3);
    e.update(1 / 60, NEAR);
    expect([e.pos.x, e.pos.z]).toEqual([6, -4]);
    e.script = null;
    e.update(1 / 60, [{ x: 300, y: 0, z: 300 }]);
    expect(Math.hypot(e.pos.x - 6, e.pos.z + 4)).toBeLessThan(0.02);
  });

  it('hits still land, and it can be killed where it stands (a dead mob is not posed)', () => {
    const e = beast();
    e.script = { x: 6, z: -4, yaw: 0, clip: 'bite' };
    e.update(1 / 60, NEAR);
    const hp = e.hp;
    expect(e.takeDamage(40, { x: 0, z: 1 }, 2)).toBe(false);
    expect(e.hp).toBe(hp - 40);
    expect(e.takeDamage(1e9, { x: 0, z: 1 }, 2)).toBe(true);
    expect(e.alive).toBe(false);
    e.script = { x: 50, z: 50, yaw: 0, clip: 'bite' };
    expect(e.update(1 / 60, NEAR)).toBeNull();
    expect([e.pos.x, e.pos.z]).toEqual([6, -4]);
  });

  it('caught mid wind-up it lets its turn go: back in the pack\'s hands, no blow owed', () => {
    const e = beast();
    const tokens = new AttackTokens<Enemy>(2);
    e.tokens = tokens;
    tokens.take(e);
    e.brain.state = 'windup';
    e.script = { x: 0, z: 0, yaw: 0, clip: 'grab' };
    expect(e.update(0.02, NEAR)).toBeNull();
    expect(e.state).toBe('idle');
    tokens.settle((x) => x.alive && (x.state === 'windup' || x.state === 'attack'));
    expect(tokens.holds(e)).toBe(false);
    // (Nor one frozen in the blow itself, who would keep the token for the whole scene.)
    tokens.take(e);
    e.brain.state = 'attack';
    e.update(0.02, NEAR);
    tokens.settle((x) => x.alive && (x.state === 'windup' || x.state === 'attack'));
    expect(tokens.holds(e)).toBe(false);
  });

  it('taken while still climbing out of its grave, it comes all the way up (not left half buried for the scene)', () => {
    const e = beast();
    e.riseFromGrave(1);
    e.script = { x: 6, z: -4, yaw: 0, clip: 'run' };
    e.update(1 / 60, NEAR);
    e.animate(1 / 60);
    expect(e.object.position.y).toBeLessThan(-1);
    for (let i = 0; i < 70; i++) { e.update(1 / 60, NEAR); e.animate(1 / 60); }
    expect(e.object.position.y).toBeCloseTo(0, 6);
    // (And released, it does not stand about "getting up" for time it already served.)
    e.script = null;
    let struck = false;
    for (let i = 0; i < 400 && !struck; i++) struck = e.update(1 / 60, [{ x: 7, y: 0, z: -4 }]) !== null;
    expect(struck).toBe(true);
  });

  it('a hero\'s hands win over the script: carried or thrown, it goes where they take it', () => {
    const e = beast();
    e.script = { x: 6, z: -4, yaw: 0, clip: 'bite' };
    e.held = true;
    e.pos.x = 20; e.pos.z = 20;
    e.update(1 / 60, NEAR);
    expect([e.pos.x, e.pos.z]).toEqual([20, 20]);
    e.held = false;
    e.pos.y = 3;
    e.thrown = { vx: 4, vy: 2, vz: 0, spin: 1, angle: 0 };
    e.update(1 / 60, NEAR);
    expect(e.pos.x).toBeGreaterThan(20);
    expect(e.thrown).not.toBeNull();
  });

  it('a crouch or a lie (dy): the body it draws sinks to it, eased, and comes back up; its place in the world stays on the ground', () => {
    const e = beast();
    const frame = () => { e.update(1 / 60, NEAR); e.animate(1 / 60); };
    e.script = { x: 6, z: -4, yaw: 0, clip: 'bite', dy: -0.45 };
    frame();
    // (On its way down, not there at a jump.)
    expect(e.object.position.y).toBeLessThan(0);
    expect(e.object.position.y).toBeGreaterThan(-0.2);
    for (let i = 0; i < 120; i++) frame();
    expect(e.object.position.y).toBeCloseTo(-0.45, 6);
    expect(e.pos.y).toBe(0);
    expect([e.object.position.x, e.object.position.z]).toEqual([6, -4]);
    // On to a clip with none: up again, eased.
    e.script = { x: 6, z: -4, yaw: 0, clip: 'grab' };
    frame();
    expect(e.object.position.y).toBeGreaterThan(-0.45);
    expect(e.object.position.y).toBeLessThan(-0.2);
    for (let i = 0; i < 120; i++) frame();
    expect(e.object.position.y).toBe(0);
    // Let go mid-crouch, it stands up out of it; carried off, it is not sunk in the hand that has it.
    e.script = { x: 6, z: -4, yaw: 0, clip: 'bite', dy: -0.45 };
    for (let i = 0; i < 120; i++) frame();
    e.script = null;
    for (let i = 0; i < 120; i++) e.animate(1 / 60);
    expect(e.object.position.y).toBe(e.pos.y);
    e.script = { x: 6, z: -4, yaw: 0, clip: 'bite', dy: -0.45 };
    e.held = true;
    for (let i = 0; i < 120; i++) e.animate(1 / 60);
    expect(e.object.position.y).toBe(e.pos.y);
  });

  it('a crouch on high ground is measured from that ground', () => {
    const e = beast();
    e.script = { x: 120, z: 0, yaw: 0, clip: 'bite', dy: -0.45 };
    for (let i = 0; i < 120; i++) { e.update(1 / 60, NEAR); e.animate(1 / 60); }
    expect(e.pos.y).toBe(2.5);
    expect(e.object.position.y).toBeCloseTo(2.05, 6);
  });

  it('cleared: its own mind again, from where the scene left it', () => {
    const e = beast();
    e.script = { x: 6, z: 0, yaw: 0, clip: 'bite' };
    for (let i = 0; i < 30; i++) e.update(1 / 60, NEAR);
    e.script = null;
    let struck = false;
    for (let i = 0; i < 400 && !struck; i++) struck = e.update(1 / 60, NEAR) !== null;
    expect(struck).toBe(true);
    // It walked back to the hero from the scene's spot.
    expect(Math.hypot(e.pos.x - NEAR[0].x, e.pos.z - NEAR[0].z)).toBeLessThan(3);
  });
});

/** A stand-in for a rigged body: what was asked of it, and which clips it has. */
function rig(clips: string[]) {
  const asked: Array<[string, boolean]> = [];
  const m = {
    playing: '', finished: false,
    has: (k: string) => clips.includes(k),
    play(k: string, once: boolean | object = false) { asked.push([k, once === true]); if (!clips.includes(k)) return false; m.playing = k; return true; },
    playStrike: () => false, holdAt: () => {}, strideSpeed: () => 0,
  };
  return { m, asked };
}
/** As much of a mob as driveClips reads (the prototype's own method, on this). */
function body(over: Record<string, unknown> = {}) {
  return {
    script: null as Enemy['script'], scriptClip: '', oneShot: null as string | null, wantFlinch: false, wantSwing: null, status: { stun: 0 }, seatedNow: false, tauntT: 0, rising: 0,
    groundSpeed: 0, returning: false, gait: '', yaw: 0, moveDirX: 0, moveDirZ: 0, def: {}, yeet: null, toppleT: -1, currentAttack: null, brain: { p: { windup: 0.4 } }, ...over,
  };
}
const drive = (self: object, m: object, st: string, entered = false): void => (Enemy.prototype as unknown as { driveClips(m: object, st: string, entered: boolean): void }).driveClips.call(self, m, st, entered);

describe('a scripted mob\'s clip', () => {
  it('loops the scene\'s clip, whatever else it would be playing (dazed, seated, flinching)', () => {
    const { m, asked } = rig(['idle', 'bite', 'hit', 'sit']);
    const self = body({ script: { x: 0, z: 0, yaw: 0, clip: 'bite' }, status: { stun: 2 }, seatedNow: true, wantFlinch: true, oneShot: 'hit' });
    for (let i = 0; i < 3; i++) drive(self, m, 'chase');
    expect(asked).toEqual([['bite', false], ['bite', false], ['bite', false]]);
    expect(m.playing).toBe('bite');
    // (A hit taken in the scene is not flinched at later, once it is let go.)
    expect(self.wantFlinch).toBe(false);
    expect(self.oneShot).toBeNull();
  });

  it('a clip the body does not have: it stands idle rather than freeze', () => {
    const { m, asked } = rig(['idle']);
    const self = body({ script: { x: 0, z: 0, yaw: 0, clip: 'grab' } });
    drive(self, m, 'idle');
    expect(asked).toEqual([['grab', false], ['idle', false]]);
    expect(m.playing).toBe('idle');
  });

  it('a one-shot (the fall, the getting up) is started once and left to hold its last frame', () => {
    const { m, asked } = rig(['idle', 'fall', 'lie', 'stand']);
    const self = body({ script: { x: 0, z: 0, yaw: 0, clip: 'fall', once: true } });
    for (let i = 0; i < 5; i++) drive(self, m, 'idle');
    expect(asked).toEqual([['fall', true]]);
    // On to the next clip of the scene: looped; and a later one-shot of the same name starts afresh.
    self.script = { x: 0, z: 0, yaw: 0, clip: 'lie' };
    drive(self, m, 'idle');
    self.script = { x: 0, z: 0, yaw: 0, clip: 'stand', once: true };
    drive(self, m, 'idle');
    drive(self, m, 'idle');
    self.script = { x: 0, z: 0, yaw: 0, clip: 'lie' };
    drive(self, m, 'idle');
    self.script = { x: 0, z: 0, yaw: 0, clip: 'stand', once: true };
    drive(self, m, 'idle');
    expect(asked.slice(1)).toEqual([['lie', false], ['stand', true], ['lie', false], ['stand', true]]);
  });

  it('a one-shot the body lacks falls back to idle, once', () => {
    const { m, asked } = rig(['idle']);
    const self = body({ script: { x: 0, z: 0, yaw: 0, clip: 'fall', once: true } });
    for (let i = 0; i < 4; i++) drive(self, m, 'idle');
    expect(asked).toEqual([['fall', true], ['idle', false]]);
  });

  it('killed in the scene it still dies its own death', () => {
    const { m, asked } = rig(['idle', 'bite', 'death']);
    const self = body({ script: { x: 0, z: 0, yaw: 0, clip: 'bite' } });
    drive(self, m, 'dead', true);
    expect(asked).toEqual([['death', true]]);
    drive(self, m, 'dead');
    expect(asked).toHaveLength(1);
  });

  it('cleared: back to its own clips, and the same one-shot plays again in the next scene', () => {
    const { m, asked } = rig(['idle', 'fall']);
    const self = body({ script: { x: 0, z: 0, yaw: 0, clip: 'fall', once: true } });
    drive(self, m, 'idle');
    self.script = null;
    drive(self, m, 'idle');
    expect(asked[asked.length - 1]).toEqual(['idle', false]);
    self.script = { x: 0, z: 0, yaw: 0, clip: 'fall', once: true };
    drive(self, m, 'idle');
    expect(asked.filter(([k]) => k === 'fall')).toHaveLength(2);
  });
});
