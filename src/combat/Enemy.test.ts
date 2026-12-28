import { describe, expect, it } from 'vitest';
import type { EnemyDef } from '../data/enemies';
import { MODELS } from '../data/models';
import { Color, SRGBColorSpace } from 'three';
import { ELEMENT_COLOR } from './Elements';
import { Enemy, attackClips, dissolveEdge, hpShare, pickMark, separate, SEPARATION, topplePose, turnToward, TURN_RATE } from './Enemy';

describe('attackClips', () => {
  it('throws (a boulder, a log, a cup) with the throw clip before the plain swing', () => {
    expect(attackClips('boulder')).toEqual(['throw', 'heavy', 'attack']);
    expect(attackClips('logthrow')).toEqual(['throw', 'heavy', 'attack']);
    expect(attackClips('cupmortar')).toEqual(['throw', 'heavy', 'attack']);
  });

  it('keeps the slam on the slam clip', () => {
    expect(attackClips('slam')[0]).toBe('charged_ground_slam');
  });
});

describe('boss clip table', () => {
  it('names the over-shoulder throw for the cyclopes, so a boulder is not thrown with the slam', () => {
    for (const id of ['cyclops', 'cyclops-lord']) expect(MODELS[id].clips?.throw).toMatch(/over_shoulder_throw/);
  });
  it('the Vale Knight swings a sword with Sir Aldric\'s slash, not its own clip that curls it into a ball (round 4)', () => {
    const d = MODELS['vale-knight'];
    expect(d.clips?.attack).toBe('combo');
    expect(d.clipFiles?.combo).toBe('vale-knight-swing.glb');
    expect(d.held?.model).toBe('greatsword');
  });
});

// The playtest of 2026-12-28: "the punch animation should look like an overhand boxing punch rather than a 2 hand swing.
// or if there is no overhand punch it should look like a kick". Meshy has no overhand punch: he kicks (Spartan_Kick,
// added to the skeleton's own rig and cut to its own file).
describe('Sir Bonesworth kicks', () => {
  it('his attack is the kick clip of his own rig, not Meshy\'s two-handed Attack', async () => {
    const d = MODELS['throne-keeper'];
    expect(d.clips?.attack).toMatch(/^kick/);
    expect(d.clipFiles?.kick).toBe('keeper-kick.glb');
    const fs = (await import('node:fs' as string)) as { existsSync(path: string): boolean };
    expect(fs.existsSync('public/models/keeper-kick.glb')).toBe(true);
  });

  // Found playing it (2026-12-28): called up within his reach of the knight he winds up in his first step, and his
  // body is there a frame later. The wind-up's clip was started only in the step the wind-up began: he stood idle
  // through all of it, and the blow landed out of nothing.
  describe('a body that is there only after the wind-up began', () => {
    const drive = (self: object, m: object, st: string, entered: boolean): void => (Enemy.prototype as unknown as { driveClips(m: object, st: string, entered: boolean): void }).driveClips.call(self, m, st, entered);
    const rig = () => {
      const struck: Array<[string, number]> = [];
      const m = {
        playing: '', finished: false, has: () => true,
        play(k: string) { m.playing = k; return true; },
        playStrike(k: string, seconds: number) { struck.push([k, seconds]); m.playing = k; return true; },
        holdAt() {}, strideSpeed: () => 1,
      };
      return { m, struck };
    };
    const mob = (stateTime: number) => ({
      script: null, scriptClip: '', oneShot: null as string | null, wantFlinch: false, wantSwing: null, status: { stun: 0 }, seatedNow: false, tauntT: 0, rising: 0, swung: false,
      groundSpeed: 0, returning: false, gait: '', yaw: 0, moveDirX: 0, moveDirZ: 0, def: {}, yeet: null, toppleT: -1, currentAttack: null, brain: { p: { windup: 1.1 }, stateTime },
    });

    it('still swings: the clip starts when the body does, its blow landing when the hit is dealt', () => {
      const { m, struck } = rig();
      const self = mob(0.3);
      drive(self, m, 'windup', false);
      expect(struck.length).toBe(1);
      expect(struck[0][0]).toBe('attack');
      expect(struck[0][1]).toBeCloseTo(0.8, 9);
      expect(self.oneShot).toBe('attack');
      // Once: the steps after it leave the swing alone.
      self.brain.stateTime = 0.4;
      drive(self, m, 'windup', false);
      drive(self, m, 'windup', false);
      expect(struck.length).toBe(1);
    });

    it('a wind-up that began with its body there is as it was: the whole wind-up, once', () => {
      const { m, struck } = rig();
      const self = mob(0);
      drive(self, m, 'windup', true);
      self.brain.stateTime = 0.5;
      drive(self, m, 'windup', false);
      expect(struck).toEqual([['attack', 1.1]]);
      // The next wind-up swings again.
      drive(self, m, 'recover', true);
      drive(self, m, 'chase', true);
      self.brain.stateTime = 0;
      drive(self, m, 'windup', true);
      expect(struck.length).toBe(2);
    });
  });
});

describe('topplePose', () => {
  const back = (80 * Math.PI) / 180;

  it('starts upright and on the ground', () => {
    const { pitch, sink } = topplePose(0);
    expect(pitch).toBeCloseTo(0, 6);
    expect(sink).toBeCloseTo(0, 6);
  });

  it('ends about 80° on its back, sunk 0.3 m', () => {
    const { pitch, sink } = topplePose(3);
    expect(pitch).toBeCloseTo(-back, 2);
    expect(sink).toBeCloseTo(-0.3, 3);
  });

  it('falls like a weight: less than half way down at half time, settled by 0.9 s', () => {
    expect(Math.abs(topplePose(0.45).pitch)).toBeLessThan(back / 2);
    expect(Math.abs(topplePose(0.9).pitch)).toBeCloseTo(back, 2);
    expect(topplePose(0.9).sink).toBeCloseTo(-0.3, 3);
  });
});

describe('pickMark: whom an enemy goes for', () => {
  const hero = { x: 0, z: 0 };
  it('the hero alone, or a boss: always the hero', () => {
    expect(pickMark(5, 0, [hero], 0, 18, false)).toBe(0);
    expect(pickMark(5, 0, [hero, { x: 5, z: 0.5 }], 0, 18, true)).toBe(0);
  });
  it('a companion nearer by more than the margin, within aggro, draws it off', () => {
    expect(pickMark(10, 0, [hero, { x: 9, z: 0 }], 0, 18, false)).toBe(1);
    // Only a little nearer: it keeps to whom it fights (no flicking between two).
    expect(pickMark(10, 0, [hero, { x: 0.5, z: 0 }], 0, 18, false)).toBe(0);
    expect(pickMark(10, 0, [hero, { x: 9.5, z: 0 }], 1, 18, false)).toBe(1);
  });
  it('a companion beyond aggro does not count, and one it chased out of aggro lets it go back to the hero', () => {
    expect(pickMark(30, 0, [hero, { x: 50, z: 0 }], 0, 18, false)).toBe(0);
    expect(pickMark(0, 0, [hero, { x: 25, z: 0 }], 1, 18, false)).toBe(0);
  });
  it('a stale index (its companion went home) falls back to the hero', () => {
    expect(pickMark(3, 0, [hero], 2, 18, false)).toBe(0);
  });
  it('a boss with the hero out of reach goes for the friend who is in it (co-op, 2026-11-21: the ring\'s boss stood idle)', () => {
    // The host far away on the island; the friend who raised him 18 m off.
    expect(pickMark(0, -998, [{ x: 0, z: 40 }, { x: 0.3, z: -980 }], 0, 24, true)).toBe(1);
    // ...and keeps to them while the hero stays out of reach, back to the hero once the hero is in it.
    expect(pickMark(0, -998, [{ x: 0, z: 40 }, { x: 0.3, z: -980 }], 1, 24, true)).toBe(1);
    expect(pickMark(0, -998, [{ x: 0, z: -990 }, { x: 0.3, z: -980 }], 1, 24, true)).toBe(0);
  });
});

describe('turnToward: the turn rate', () => {
  it('turns at most the step, the short way round, and lands on the target once within it', () => {
    expect(turnToward(0, 1, TURN_RATE.mob / 60)).toBeCloseTo(7 / 60);
    expect(turnToward(0, 0.05, 0.1)).toBeCloseTo(0.05);
    // From 170 to -170 degrees: 20 degrees through ±180, not 340 the long way.
    const a = (170 * Math.PI) / 180;
    const y = turnToward(a, -a, 0.1);
    expect(Math.abs(y)).toBeGreaterThan(a);
  });
  it('a boss takes about a second to come about through 180 degrees; a mob under half that', () => {
    const steps = (rate: number) => { let y = 0, n = 0; while (Math.abs(y - Math.PI) > 1e-6 && n < 1000) { y = turnToward(y, Math.PI - 1e-9, rate / 60); n++; } return n / 60; };
    expect(steps(TURN_RATE.boss)).toBeGreaterThan(0.9);
    expect(steps(TURN_RATE.mob)).toBeLessThan(0.5);
  });
});

describe('separate: a pack does not stand in itself', () => {
  const body = (x: number, z: number, radius: number) => ({ pos: { x, z }, radius, shove(dx: number, dz: number) { this.pos.x += dx; this.pos.z += dz; } });
  it('parts two overlapping bodies at SEPARATION m/s between them, never past touching', () => {
    const a = body(0, 0, 1), b = body(1, 0, 1);
    separate([a, b], 0.1);
    expect(b.pos.x - a.pos.x).toBeCloseTo(1 + SEPARATION * 0.1);
    for (let i = 0; i < 200; i++) separate([a, b], 0.1);
    expect(b.pos.x - a.pos.x).toBeCloseTo(2);
  });
  it('the smaller gives the more way; bodies apart are left alone; bodies on one spot still part', () => {
    const boss = body(0, 0, 3), mob = body(2, 0, 0.5);
    separate([boss, mob], 0.1);
    expect(mob.pos.x - 2).toBeGreaterThan(5 * -boss.pos.x);
    expect(-boss.pos.x).toBeGreaterThan(0);
    const far = body(10, 0, 1), near = body(0, 0, 1);
    separate([far, near], 0.1);
    expect(far.pos.x).toBe(10);
    const p = body(0, 0, 1), q = body(0, 0, 1);
    separate([p, q], 0.1);
    expect(Math.hypot(p.pos.x - q.pos.x, p.pos.z - q.pos.z)).toBeGreaterThan(0.1);
  });
});

describe('dissolveEdge', () => {
  it('burns in its element\'s colour, lifted so even the fog\'s navy glows', () => {
    const fog = new Color(dissolveEdge('fog'));
    const hsl = { h: 0, s: 0, l: 0 };
    fog.getHSL(hsl, SRGBColorSpace);
    expect(hsl.l).toBeGreaterThanOrEqual(0.49);
    const blood = new Color(ELEMENT_COLOR.blood).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);
    if (blood.l >= 0.5) expect(dissolveEdge('blood')).toBe(new Color(ELEMENT_COLOR.blood).getHex());
  });
});

describe('no cartoon squash (the user\'s call of 2026-11-16: realistic, not comic)', () => {
  it('a hit leaves the body its own size', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy(ENEMY_DEFS.beast, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    const s0 = e.object.scale.y;
    e.takeDamage(1, { x: 1, z: 0 }, 6);
    for (let i = 0; i < 6; i++) { e.update(0.02, [{ x: 30, y: 0, z: 30 }]); e.animate(0.02); expect(e.object.scale.y).toBeCloseTo(s0, 5); expect(e.object.scale.x).toBeCloseTo(s0, 5); }
  });
});

describe('knockdowns (v12: heavy blows put small mobs on the ground)', () => {
  it('a heavy blow tips it over along the blow, it lies stunned, then it is back on its feet', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy(ENEMY_DEFS.beast, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    e.takeDamage(1, { x: 1, z: 0 }, 8);
    expect(e.downed).toBe(true);
    let most = 0;
    for (let i = 0; i < 40; i++) { e.update(0.02, [{ x: 30, y: 0, z: 30 }]); e.animate(0.02); most = Math.max(most, Math.hypot(e.object.rotation.x, e.object.rotation.z)); }
    expect(most).toBeGreaterThan(1.1);
    expect(e.status.stun).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) { e.update(0.02, [{ x: 30, y: 0, z: 30 }]); e.animate(0.02); }
    expect(e.downed).toBe(false);
    expect(Math.hypot(e.object.rotation.x, e.object.rotation.z)).toBeLessThan(0.15);
  });
  it('a light blow only flinches', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy(ENEMY_DEFS.beast, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    e.takeDamage(1, { x: 1, z: 0 }, 2);
    expect(e.downed).toBe(false);
  });
});

describe('dodging telegraphed spells (v12: smarter mobs)', () => {
  it('a mob under a rune circle sometimes jumps clear, away from its middle', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy(ENEMY_DEFS.beast, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    expect(e.dodge(-1, 0, 4, () => 0.99)).toBe(false);
    expect(e.dodge(-1, 0, 4, () => 0.01)).toBe(true);
    for (let i = 0; i < 20; i++) e.update(0.02, [{ x: 30, y: 0, z: 30 }]);
    expect(e.pos.x).toBeGreaterThan(1);
  });
  it('a boss, a dazed or a downed mob does not', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy(ENEMY_DEFS.beast, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    e.afflict('stun', 2);
    expect(e.dodge(-1, 0, 4, () => 0)).toBe(false);
  });
});

describe('dying while knocked down (review 2026-11-16)', () => {
  it('the body is set upright for its death fall, not tipped past flat', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy(ENEMY_DEFS.beast, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    e.takeDamage(1, { x: 1, z: 0 }, 8);
    for (let i = 0; i < 20; i++) { e.update(0.02, [{ x: 30, y: 0, z: 30 }]); e.animate(0.02); }
    e.takeDamage(1e6, { x: 1, z: 0 }, 1);
    e.animate(0.02);
    expect(e.downed).toBe(false);
    expect(Math.hypot(e.object.rotation.x, e.object.rotation.z)).toBeLessThan(0.05);
  });
});

describe('legs off (award cut, 2026-11-18)', () => {
  it('a mob that lost a leg hops along at the hop\'s own slow pace, travelling only in the air; both legs gone, 35 %', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const { hopSpeed } = await import('./Stance');
    const e = new Enemy(ENEMY_DEFS.beast, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    const p0 = e.pace;
    e.lost.add('leftLeg');
    expect(e.pace).toBeCloseTo(p0 * 0.9);
    const travel = (e as unknown as { legTravel(dt: number, moving: boolean): number }).legTravel.bind(e);
    let d = 0, still = 0;
    for (let i = 0; i < 240; i++) { const k = travel(1 / 60, true); d += ENEMY_DEFS.beast.speed * k / 60; if (k === 0) still++; }
    expect(d).toBeGreaterThan(hopSpeed() * 4 * 0.8);
    expect(d).toBeLessThan(hopSpeed() * 4 * 1.2);
    expect(still / 240).toBeGreaterThan(0.5);
    e.lost.add('rightLeg');
    expect(e.pace).toBeCloseTo(p0 * 0.35);
  });
});

describe('hpShare (the playtest of 2026-11-21: boss bars ran past their panel in co-op)', () => {
  it('measures health against the co-op-scaled maximum', () => {
    expect(hpShare({ hp: 1800, hpScale: 1.8, def: { maxHp: 1000 } })).toBeCloseTo(1);
    expect(hpShare({ hp: 900, hpScale: 1.8, def: { maxHp: 1000 } })).toBeCloseTo(0.5);
  });
  it('never leaves 0..1 (a snapshot ahead of the scale, a dead body)', () => {
    expect(hpShare({ hp: 4000, hpScale: 1, def: { maxHp: 1000 } })).toBe(1);
    expect(hpShare({ hp: -5, hpScale: 1, def: { maxHp: 1000 } })).toBe(0);
  });
});

describe('pickMark with the hero down (the playtest of 2026-11-21: bosses kept hitting the dead player)', () => {
  const marks = [{ x: 0, z: 0 }, { x: 30, z: 0 }, { x: 12, z: 0 }];
  it('a boss leaves a downed hero for the nearest one still standing', () => {
    expect(pickMark(1, 0, marks, 0, 10, true, 1, true)).toBe(2);
  });
  it('a mob does too, even past its aggro range', () => {
    expect(pickMark(1, 0, marks, 0, 5, false, 1, true)).toBe(2);
  });
  it('with nobody else up, it stays on the hero (and does nothing to a downed one)', () => {
    expect(pickMark(1, 0, [{ x: 0, z: 0 }], 0, 10, true, 1, true)).toBe(0);
  });
  it('a boss still keeps to a hero who stands', () => {
    expect(pickMark(1, 0, marks, 0, 10, true, 1, false)).toBe(0);
  });
});

describe('a solid appearing under a mob (the playtest of 2026-11-21: a skeleton stood on Orlan\'s head)', () => {
  async function onTrunk() {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const { HeightWorld } = await import('../world/Colliders');
    const w = new HeightWorld({ heightAt: () => 0 });
    const e = new Enemy(ENEMY_DEFS.beast, { x: 0, z: 0 } as never, w);
    for (let i = 0; i < 10; i++) e.update(0.02, [{ x: 0, y: 0, z: 40 }]);
    // An Overgrowth trunk (4 m) springs up right under it.
    const trunk = { kind: 'cyl' as const, x: 0.2, z: 0, r: 1.2, top: 4 };
    w.moving.push(trunk);
    return { e, trunk };
  }
  it('is never lifted onto it', async () => {
    const { e } = await onTrunk();
    let most = 0;
    for (let i = 0; i < 90; i++) { e.update(0.02, [{ x: 0, y: 0, z: 40 }]); most = Math.max(most, e.pos.y); }
    expect(most).toBeLessThan(1.3);
  });
  it('is pushed out of it, sideways', async () => {
    const { e, trunk } = await onTrunk();
    for (let i = 0; i < 30; i++) e.update(0.02, [{ x: 0, y: 0, z: 40 }]);
    expect(Math.hypot(e.pos.x - trunk.x, e.pos.z - trunk.z)).toBeGreaterThan(trunk.r);
  });
  it('with no way out nearby, it still never walks through a wall beside it (the review of 2026-11-21)', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const { HeightWorld } = await import('../world/Colliders');
    const w = new HeightWorld({ heightAt: () => 0 });
    const e = new Enemy(ENEMY_DEFS.beast, { x: 0, z: 0 } as never, w);
    for (let i = 0; i < 10; i++) e.update(0.02, [{ x: 8, y: 0, z: 0 }]);
    // A wide stone circle grows up under it (no free ground within 4 m), a castle wall 1 m away the way it chases.
    w.moving.push({ kind: 'cyl', x: e.pos.x, z: e.pos.z, r: 7, top: 3 });
    w.moving.push({ kind: 'box', x: e.pos.x + 2.5, z: e.pos.z, hw: 1, hd: 8, top: 10 });
    const x0 = e.pos.x;
    for (let i = 0; i < 120; i++) e.update(0.02, [{ x: 8, y: 0, z: 0 }]);
    expect(e.pos.x).toBeLessThan(x0 + 1.5);
  });
  it('still climbs a step (a kerb, a stair) as before', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const { HeightWorld } = await import('../world/Colliders');
    const w = new HeightWorld({ heightAt: () => 0 });
    w.moving.push({ kind: 'cyl', x: 0, z: 0, r: 3, top: 0.6 });
    const e = new Enemy(ENEMY_DEFS.beast, { x: 0, z: 0 } as never, w);
    for (let i = 0; i < 60; i++) e.update(0.02, [{ x: 0, y: 0, z: 40 }]);
    expect(e.pos.y).toBeGreaterThan(0.5);
  });
});

describe('the Lake Lurker roams his pond (round 2 of the co-op playtest, 2026-11-21)', () => {
  const pond = { x: -18, z: -18, r: 12 };
  const spawn = async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS, ENEMY_SPAWNS } = await import('../data/enemies');
    const s = ENEMY_SPAWNS.find((x) => x.kind === 'lurker')!;
    return new Enemy(ENEMY_DEFS.lurker, { x: s.x, z: s.z, patrol: s.patrol }, { heightAt: () => 0 } as never);
  };
  it('alone, he patrols round it: more than half way round in 30 s, never out of the water', async () => {
    const e = await spawn();
    const a0 = Math.atan2(e.pos.z - pond.z, e.pos.x - pond.x);
    let turned = 0, prev = a0, worst = 0;
    for (let t = 0; t < 30; t += 0.05) {
      e.update(0.05, [{ x: 200, y: 0, z: 200 }]);
      const a = Math.atan2(e.pos.z - pond.z, e.pos.x - pond.x);
      turned += Math.abs(Math.atan2(Math.sin(a - prev), Math.cos(a - prev)));
      prev = a;
      worst = Math.max(worst, Math.hypot(e.pos.x - pond.x, e.pos.z - pond.z));
    }
    expect(turned).toBeGreaterThan(Math.PI);
    expect(worst).toBeLessThan(pond.r);
  });
  it('fighting someone on the bank, he never climbs out after them', async () => {
    const e = await spawn();
    // (Part way round first: his home moves with his patrol, so the leash alone would not keep him in.)
    let worst = 0, best = { d: Infinity, x: 0, z: 0 };
    for (let t = 0; t < 30; t += 0.05) {
      e.update(0.05, [{ x: 200, y: 0, z: 200 }]);
      const d = Math.hypot(e.pos.x - (pond.x + pond.r), e.pos.z - pond.z);
      if (d < best.d) best = { d, x: e.pos.x, z: e.pos.z };
    }
    for (let t = 0; t < 20; t += 0.05) {
      const dx = e.pos.x - pond.x, dz = e.pos.z - pond.z, l = Math.hypot(dx, dz) || 1;
      e.update(0.05, [{ x: pond.x + (dx / l) * (pond.r + 3), y: 0, z: pond.z + (dz / l) * (pond.r + 3) }]);
      worst = Math.max(worst, Math.hypot(e.pos.x - pond.x, e.pos.z - pond.z));
    }
    expect(worst).toBeLessThan(pond.r);
  });
});

describe('a boss\'s moves by its phase (Big Gerald reborn, 2026-11-21)', () => {
  it('never picks a move whose phase it has not reached, nor one out of range', async () => {
    const { pickAttack } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const atk = ENEMY_DEFS.octopus.attacks!;
    const seen = (phase: 1 | 2 | 3) => new Set(Array.from({ length: 200 }, (_v, i) => pickAttack(atk, 5, phase, () => i / 200)?.kind));
    for (const k of ['ink', 'whirlpool', 'erupt']) { expect(seen(1).has(k as never)).toBe(false); }
    expect(['ink', 'whirlpool', 'erupt'].some((k) => seen(2).has(k as never))).toBe(true);
    expect(pickAttack(atk, 999, 3, () => 0)).toBeNull();
  });
});

describe('a boss with no move in reach (Big Gerald reborn, 2026-11-21)', () => {
  it('closes in instead of winding up a move it has not picked (no stale reach from its last move)', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const def = { ...ENEMY_DEFS.beast, body: 'proxy' as const, attacks: [{ kind: 'slam' as const, range: 15, windup: 0.5, recover: 0.5, weight: 1 }, { kind: 'roots' as const, range: 4, windup: 0.5, recover: 0.5, weight: 1 }] };
    const e = new Enemy(def, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    // (First a far move is picked; then only the near one is left, from where the far one's reach no longer fits it.)
    let empty = 0;
    for (let i = 0; i < 200; i++) {
      if (i === 20) (e as { def: EnemyDef }).def = { ...e.def, attacks: e.def.attacks!.slice(1) };
      e.update(0.05, [{ x: e.pos.x + 12, y: 0, z: e.pos.z }]);
      if (e.brain.state === 'windup' && (!e.currentAttack || !e.def.attacks!.includes(e.currentAttack))) empty++;
    }
    expect(empty).toBe(0);
  });
});

describe('a mob kept in its pen (the review of 2026-11-21)', () => {
  it('pushed out, it walks back one step at a time, never jumps to the edge', async () => {
    const { penStep } = await import('./Enemy');
    const pen = { x: 0, z: 0, r: 10 };
    const [x, z] = penStep(pen, 14, 0, 14, 0, 0.3);
    expect(x).toBeCloseTo(13.7, 5); expect(z).toBe(0);
    const [ix, iz] = penStep(pen, 5, 0, 12, 0, 0.3);
    expect(ix).toBe(10); expect(iz).toBe(0);
    expect(penStep(pen, 1, 1, 2, 2, 0.3)).toEqual([2, 2]);
  });
});

describe('a fight another player is still in (4-player playtest 2026-11-22: the host\'s portal healed the boss)', () => {
  it('holds for someone within its territory, not for someone far off', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    // (A stand-in with the fields it reads: a real Enemy needs a DOM for its labels.)
    const e = { territory: 8, def: ENEMY_DEFS.beast, spawn: { x: 0, z: 0 }, pos: { x: 0, y: 0, z: 0 } };
    const holds = (p: { x: number; z: number }) => Enemy.prototype.holdsFor.call(e as never, p);
    const reach = ENEMY_DEFS.beast.brain.aggroRange;
    expect(holds({ x: 3, z: 0 })).toBe(true);
    expect(holds({ x: 500, z: 0 })).toBe(false);
    // (Only as far as it would pick that friend to fight, pickMark's reach: further out it turns away next step.)
    expect(holds({ x: reach * 1.1, z: 0 })).toBe(false);
  });

  it('counts only other players as friends, never hired soldiers (review 2026-11-22: solo resets stuck)', async () => {
    const { fightFriends } = await import('./CombatSystem');
    const list = [{ hp: 10, slot: 1 }, { hp: 0, slot: 2 }, { hp: 10 }];
    expect(fightFriends(list as never)).toEqual([{ hp: 10, slot: 1 }]);
  });
});

describe('a guest\'s hit on the host\'s boss (the playtest of 2026-11-25: "boss HP flicked back and forth")', () => {
  it('stays down while the host\'s older snapshots still show the health from before it', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy(ENEMY_DEFS.troll, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    const full = e.hp;
    e.predictHit(500);
    expect(e.hp).toBe(full - 500);
    // Snapshots from before the host took the hit: the bar does not jump back up.
    for (let i = 0; i < 10; i++) { e.netDrive(0, 0, 0, 0, 'chase', full, null, false, 1 / 60); expect(e.hp).toBe(full - 500); }
    // The host's word arrives (a little more landed there, a crit): its health from then on.
    e.netDrive(0, 0, 0, 0, 'chase', full - 620, null, false, 1 / 60);
    expect(e.hp).toBe(full - 620);
    e.netDrive(0, 0, 0, 0, 'chase', full - 700, null, false, 1 / 60);
    expect(e.hp).toBe(full - 700);
  });

  it('gives up on a hit the host never took, after a second', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy(ENEMY_DEFS.troll, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    const full = e.hp;
    e.predictHit(500);
    for (let i = 0; i < 70; i++) e.netDrive(0, 0, 0, 0, 'chase', full, null, false, 1 / 60);
    expect(e.hp).toBe(full);
  });

  it('comes back from death at full health, not held at the killing blow\'s 1 HP (review of 2026-11-25)', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy(ENEMY_DEFS.troll, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    const full = e.hp;
    e.predictHit(full * 10);
    e.takeDamage(full, { x: 0, z: 0 }, 0); // the host's kill message
    for (let i = 0; i < 120; i++) e.netDrive(0, 0, 0, 0, 'idle', full, null, false, 1 / 60);
    expect(e.alive).toBe(true);
    expect(e.hp).toBe(full);
  });

  it('holds at most HIT_HOLD from the first hit, however many follow (a healing boss: review of 2026-11-25)', async () => {
    const { Enemy, HIT_HOLD } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy(ENEMY_DEFS.troll, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    const full = e.hp;
    e.netDrive(0, 0, 0, 0, 'chase', full - 1000, null, false, 1 / 60);
    // Hits every half second while the host heals it: the host's health never gets back down to where the hold began.
    let t = 0;
    for (let k = 0; k < 6; k++) {
      e.predictHit(300);
      for (let i = 0; i < 30; i++) { t += 1 / 60; e.netDrive(0, 0, 0, 0, 'chase', full - 1000 + 50, null, false, 1 / 60); }
    }
    expect(t).toBeGreaterThan(HIT_HOLD * 2);
    // Never more than the hits of the last HIT_HOLD under the host's health (not every hit since the first)...
    expect(e.hp).toBeGreaterThanOrEqual(full - 950 - 2 * 300);
    // ...and the host's own health once the hits stop.
    for (let i = 0; i < 70; i++) e.netDrive(0, 0, 0, 0, 'chase', full - 950, null, false, 1 / 60);
    expect(e.hp).toBe(full - 950);
  });

  it('a step with no snapshot keeps the hold (the host\'s last word, not our own guess)', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy(ENEMY_DEFS.troll, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    const full = e.hp;
    e.predictHit(500);
    e.netDrive(0, 0, 0, 0, 'chase', e.hostHp, null, false, 1 / 60);
    e.netDrive(0, 0, 0, 0, 'chase', full, null, false, 1 / 60);
    expect(e.hp).toBe(full - 500);
  });

  it('never kills on the guest (the host says when it dies)', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy(ENEMY_DEFS.troll, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    e.predictHit(e.hp * 10);
    expect(e.alive).toBe(true);
    expect(e.hp).toBeGreaterThan(0);
  });
});

describe('a mob the black hole ate comes back whole (review C5, round 10)', () => {
  it('respawned, it is no longer swallowed: seen, full size, and its next death is shown', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy(ENEMY_DEFS.beast, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    const s0 = e.object.scale.y;
    e.swallow = 1;
    e.takeDamage(1e9, { x: 0, z: 0 }, 0);
    e.swallow = 0;
    e.object.visible = false;
    for (let t = 0; t < (ENEMY_DEFS.beast.respawn ?? 30) + 2 && !e.alive; t += 0.1) { e.update(0.1, [{ x: 300, y: 0, z: 300 }]); e.animate(0.1); }
    expect(e.alive).toBe(true);
    expect(e.swallow).toBe(-1);
    e.animate(0.02);
    expect(e.object.scale.y).toBeCloseTo(s0, 5);
  });
});

describe('a guest joining late: a mob the host already has dead', () => {
  const guest = async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    return new Enemy(ENEMY_DEFS.beast, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
  };
  type Mob = Awaited<ReturnType<typeof guest>>;
  const step = (e: Mob, state: 'dead' | 'idle', hp: number, seconds: number) => { for (let i = 0; i < Math.round(seconds * 60); i++) e.netDrive(0, 0, 0, 0, state, hp, null, false, 1 / 60); };

  it('is dead here too once the host has said so for two seconds with no word of a kill', async () => {
    // (It fell before this player joined: the kill was told then, to those who were there. Until this fix the
    // joiner kept a copy that stood where it was and could not be killed: the host ignores blows on its dead.)
    const e = await guest();
    step(e, 'dead', 0, 1);
    expect(e.alive).toBe(true);
    step(e, 'dead', 0, 1.2);
    expect(e.alive).toBe(false);
    expect(e.hp).toBe(0);
    // ...and there is no fall to watch: it is past its death's hold (the body burns away), not at the start of one.
    expect(e.deadFor).toBeGreaterThan(30);
  });

  it('is not taken for dead by a moment of it (the kill is on its way: the fall is the kill\'s to show)', async () => {
    const e = await guest();
    step(e, 'dead', 0, 0.5);
    step(e, 'idle', e.def.maxHp, 0.5);
    step(e, 'dead', 0, 1.8);
    expect(e.alive).toBe(true);
  });

  it('stands again when the host\'s does', async () => {
    const e = await guest();
    step(e, 'dead', 0, 2.5);
    expect(e.alive).toBe(false);
    step(e, 'idle', e.def.maxHp, 0.2);
    expect(e.alive).toBe(true);
    expect(e.hp).toBe(e.def.maxHp);
  });
});
