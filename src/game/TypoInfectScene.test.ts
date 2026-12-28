import { describe, expect, it } from 'vitest';
import type { Object3D, Vector3 } from 'three';
import { ENEMY_DEFS, type EnemyDef, type TypoKind } from '../data/enemies';
import { ASCII } from '../data/world';
import type { PlainOptions } from '../render/PlainMask';
import { BITE_S, CATCH_S, FALL_S, INFECT_EVERY, POND, RISE_S, SAVE_COINS, SPOTS, SPILL_BURST, TURN_S, infectAt, infectEnd, infectOutputs } from './TypoInfect';
import { BITERS, CUE, FIRST, GROUNDED, HUNT, LIVING, REACH, SAVED, SPILL_FADE, TURNED, VICTIMS, TypoInfectScene, type InfectBody, type InfectMob, type TypoInfectDeps } from './TypoInfectScene';

/** A stand-in mob: what the scene reads of one, for these checks to change. */
type Mob = { -readonly [K in keyof InfectMob]: InfectMob[K] } & { def: EnemyDef; x: number; z: number; hunt: number; gone: boolean };
interface Body extends InfectBody {
  model: string;
  at: { x: number; y: number; z: number; yaw: number } | null;
  /** Every clip asked for, a looped one once for each run of asking. */
  played: Array<{ clip: string; once: boolean; fit: number | undefined }>;
  speed: number;
  glowed: number;
  updates: number;
  disposed: boolean;
}

/** By the pond; in the gorge but too far up it for the scene; out of the realm altogether. */
const NEAR = { x: POND.x + 9, z: POND.z - 6 }, FAR = { x: ASCII.x, z: ASCII.z - 30 }, OUT = { x: 0, z: 40 };
/** The yard's ground in these checks (not 0: a height that is not asked for would show). */
const GROUND = 0.25;
const r2 = (v: number): number => Math.round(v * 100) / 100;

interface Opts { guest?: boolean; versus?: boolean; wave?: boolean; has?: (k: TypoKind) => boolean; at?: { x: number; z: number }; clock?: { now: number }; quality?: 'high' | 'low' }

/** The scene against stand-ins for the fight, the mask, the spill, the bodies, the HUD and the session; everything it did is kept. */
function setup(o: Opts = {}) {
  const flags = { guest: !!o.guest, versus: !!o.versus, wave: !!o.wave, quality: o.quality ?? ('high' as 'high' | 'low'), bodies: true };
  const clock = o.clock ?? { now: 1000 };
  const players = [{ ...(o.at ?? NEAR), down: false }];
  const mobs: Mob[] = [], despawned: Mob[] = [], bodies: Body[] = [];
  const masks: Array<{ root: Object3D; opts: PlainOptions; on: boolean }> = [];
  const bursts: Array<{ x: number; y: number; z: number; n: number; ground: number; t: number }> = [];
  const fades: number[] = [], levels: string[] = [];
  const said: string[] = [], sent: Array<[string, number[] | undefined]> = [], paid: number[] = [];
  let ids = 100, spillSteps = 0, preloads = 0;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const combat: TypoInfectDeps['combat'] = {
    callUp(def, x, z, hunt) {
      if (!flags.bodies) return null;
      const e: Mob = { alive: true, hp: def.maxHp, netId: ids++, yaw: 0, script: null, aggro: false, def, x, z, hunt, gone: false };
      mobs.push(e);
      return e;
    },
    despawn(e) { const m = e as Mob; if (m.gone) return false; m.gone = true; despawned.push(m); return true; },
    present: (e) => !(e as Mob).gone,
    enemyByNet: (id) => mobs.find((m) => m.netId === id && !m.gone),
  };
  const deps: TypoInfectDeps = {
    combat,
    mask: { add(root, opts) { const e = { root, opts, on: true }; masks.push(e); return () => { e.on = false; }; } },
    spill: {
      burst(at, n, groundAt) { bursts.push({ x: at.x, y: at.y, z: at.z, n, ground: groundAt(at.x, at.z), t: scene.t }); },
      fade(seconds) { fades.push(seconds); },
      update() { spillSteps++; },
      setQuality(level) { levels.push(level); },
    },
    body(model) {
      const b: Body = {
        model, root: { model } as unknown as Object3D, at: null, played: [], speed: 1, glowed: 0, updates: 0, disposed: false,
        place(x, y, z, yaw) { b.at = { x, y, z, yaw }; },
        play(clip, once = false, speed = 1, fit) {
          const last = b.played[b.played.length - 1];
          b.speed = speed;
          if (once || !last || last.clip !== clip || last.once) b.played.push({ clip, once, fit });
        },
        glow(k) { b.glowed = k; },
        update() { b.updates++; },
        dispose() { b.disposed = true; },
      };
      bodies.push(b);
      return b;
    },
    groundAt: () => GROUND,
    hud: { announce: (t) => { said.push(t); } },
    has: o.has ?? (() => true),
    players: () => players,
    quality: () => flags.quality,
    waveRunning: () => flags.wave,
    guest: () => flags.guest,
    versus: () => flags.versus,
    now: () => clock.now,
    send: (st, at) => { sent.push([st, at]); },
    pay: (n) => { paid.push(n); },
    preload: () => { preloads++; },
    rnd,
  };
  const scene = new TypoInfectScene(deps);
  /** Plays on `seconds`; `each` runs before every step (a blow struck, a player gone). */
  const step = (seconds: number, dt = 1 / 30, each?: () => void) => {
    for (let t = 0; t < seconds - 1e-9; t += dt) { each?.(); clock.now += dt; scene.update(dt); }
  };
  /** Plays until a scene runs (at most `most` seconds). */
  const untilRunning = (most = 200, dt = 1 / 30) => { for (let t = 0; t < most && !scene.running; t += dt) step(dt, dt); return scene.running; };
  const untilOver = (most = 60, dt = 1 / 30, each?: () => void) => { for (let t = 0; t < most && scene.running; t += dt) step(dt, dt, each); return !scene.running; };
  return { scene, deps, step, untilRunning, untilOver, flags, clock, players, mobs, despawned, bodies, masks, bursts, fades, levels, said, sent, paid, spillSteps: () => spillSteps, preloads: () => preloads };
}

const kinds = (mobs: Mob[]) => mobs.map((m) => m.def.kind);
const moveTo = (p: { x: number; z: number }, to: { x: number; z: number }) => { p.x = to.x; p.z = to.z; };

describe('when the scene plays', () => {
  it('waits for a player by the pond, then begins 6 to 10 seconds on', () => {
    const s = setup({ at: FAR });
    s.step(200, 0.1);
    expect(s.mobs.length).toBe(0);
    expect(s.scene.running).toBe(false);
    moveTo(s.players[0], NEAR);
    s.step(FIRST[0] - 0.2);
    expect(s.scene.running).toBe(false);
    s.step(FIRST[1] - FIRST[0] + 0.4);
    expect(s.scene.running).toBe(true);
    expect(s.mobs.length).toBe(3);
    // (Its bodies were sent for as the player came near, not as the first frame of it was due.)
    expect(s.preloads()).toBe(1);
  });

  it('not while the typo wave runs: it begins once the wave is over', () => {
    const s = setup({ wave: true });
    s.step(40);
    expect(s.scene.running).toBe(false);
    expect(s.mobs.length).toBe(0);
    s.flags.wave = false;
    s.step(0.1);
    expect(s.scene.running).toBe(true);
  });

  it('never in a PvP match, never without the bodies to play it, never by a guest\'s own clock', () => {
    for (const s of [setup({ versus: true }), setup({ has: () => false }), setup({ has: (k) => k !== 'typo-blue' }), setup({ guest: true })]) {
      s.step(60, 0.1);
      expect(s.scene.running).toBe(false);
      expect(s.mobs.length).toBe(0);
      expect(s.bodies.length).toBe(0);
      expect(s.scene.start()).toBe(false);
    }
  });

  it('a typo that cannot be called up: no scene, and nobody left standing about from the try', () => {
    const s = setup();
    s.flags.bodies = false;
    s.step(30);
    expect(s.scene.running).toBe(false);
    expect(s.bodies.length).toBe(0);
    expect(s.masks.length).toBe(0);
    expect(s.sent.length).toBe(0);
  });

  it('the next one comes 75 to 110 seconds after the last ended', () => {
    const s = setup();
    expect(s.untilRunning()).toBe(true);
    expect(s.untilOver()).toBe(true);
    const ended = s.clock.now;
    s.step(INFECT_EVERY[0] - 0.5, 0.1);
    expect(s.scene.running).toBe(false);
    s.step(INFECT_EVERY[1] - INFECT_EVERY[0] + 1, 0.1);
    expect(s.scene.running).toBe(true);
    const began = s.clock.now - s.scene.t;
    expect(began - ended).toBeGreaterThanOrEqual(INFECT_EVERY[0] - 0.2);
    expect(began - ended).toBeLessThanOrEqual(INFECT_EVERY[1] + 0.2);
  });

  it('due while nobody was by the pond: it waits for them, and then those few seconds more', () => {
    const s = setup();
    s.untilRunning(); s.untilOver();
    moveTo(s.players[0], FAR);
    s.step(INFECT_EVERY[1] + 20, 0.1);
    expect(s.scene.running).toBe(false);
    moveTo(s.players[0], NEAR);
    s.step(FIRST[0] - 0.2);
    expect(s.scene.running).toBe(false);
    s.step(FIRST[1] - FIRST[0] + 0.4);
    expect(s.scene.running).toBe(true);
  });
});

describe('the biters', () => {
  it('three typos are called up at their marks, in three shirts, hunting as any typo does', () => {
    const s = setup();
    s.untilRunning();
    expect(BITERS).toEqual(['typo', 'typo-teal', 'typo-gold']);
    expect(kinds(s.mobs)).toEqual(['typo', 'typo-teal', 'typo-gold']);
    const st = infectAt(0);
    s.mobs.forEach((m, i) => {
      expect([m.x, m.z]).toEqual([st.biters[i].pose!.x, st.biters[i].pose!.z]);
      expect(m.hunt).toBe(HUNT);
      expect(m.yaw).toBe(st.biters[i].pose!.yaw);
    });
    expect(HUNT).toBe(ENEMY_DEFS.typo.brain.aggroRange);
  });

  it('every frame each is scripted to the scene\'s pose (a crouch sunk to the ground), and let go when the bite is over', () => {
    const s = setup();
    s.untilRunning();
    let frames = 0, crouched = 0;
    while (s.scene.running && frames < 2000) {
      const st = infectAt(s.scene.t);
      s.mobs.slice(0, 3).forEach((m, i) => {
        const p = st.biters[i].pose;
        if (!p) { expect(m.script, `biter ${i} at ${s.scene.t}`).toBeNull(); return; }
        expect(m.script).toMatchObject({ x: p.x, z: p.z, yaw: p.yaw, clip: p.clip, once: !!p.once, dy: GROUNDED[p.clip] ?? 0 });
        if (p.clip === 'bite') crouched++;
      });
      s.step(1 / 30);
      frames++;
    }
    expect(frames).toBeGreaterThan(TURN_S * 30 - 3);
    expect(crouched).toBeGreaterThan(100);
    expect(GROUNDED.bite).toBeLessThan(0);
    for (const m of s.mobs) expect(m.script).toBeNull();
  });

  it('one killed is out of the scene from that moment; one hit, or carried off, is let go at once and turns on whoever did it', () => {
    const s = setup();
    s.untilRunning();
    s.step(CATCH_S + 1);
    s.mobs[0].alive = false;
    s.mobs[1].hp -= 30;
    s.mobs[2].held = true;
    s.step(1 / 30);
    expect(s.mobs[1].script).toBeNull();
    expect(s.mobs[2].script).toBeNull();
    const st = s.scene.state()!;
    expect(st.biters.map((b) => b.out)).toEqual(['down', 'provoked', 'provoked']);
    // Its own mind for good: the scene never takes it back.
    s.mobs[2].held = false;
    s.step(3);
    expect(s.mobs[1].script).toBeNull();
    expect(s.mobs[2].script).toBeNull();
    expect(s.scene.state()!.biters.map((b) => b.out)).toEqual(['down', 'provoked', 'provoked']);
  });
});

describe('a blow on a biter is told from its life being rescaled', () => {
  it('a friend leaves the session and every mob\'s life is scaled down: nobody was hit, the scene goes on', () => {
    const s = setup();
    s.untilRunning();
    s.step(CATCH_S + 1);
    for (const m of s.mobs) { m.hpScale = 0.5; m.hp = Math.round(m.hp * 0.5); }
    s.step(1);
    expect(s.scene.state()!.biters.map((b) => b.out)).toEqual([null, null, null]);
    for (const m of s.mobs) expect(m.script).not.toBeNull();
    // A real blow after it still counts, however small.
    s.mobs[0].hp -= 1;
    s.step(1 / 30);
    expect(s.scene.state()!.biters.map((b) => b.out)).toEqual(['provoked', null, null]);
  });

  it('a slow burn counts too, once it has taken a point of life: a little every frame adds up', () => {
    const s = setup();
    s.untilRunning();
    s.step(CATCH_S + 1);
    s.step(0.5, 1 / 60, () => { s.mobs[1].hp -= 0.2; });
    expect(s.scene.state()!.biters.map((b) => b.out)).toEqual([null, 'provoked', null]);
  });
});

describe('the victims', () => {
  it('two pilgrims in full colour, each a body in the gorge, put where the scene has him every frame', () => {
    const s = setup();
    s.untilRunning();
    expect(VICTIMS).toEqual(['pilgrim-red', 'pilgrim-blue']);
    expect(s.bodies.map((b) => b.model)).toEqual(['pilgrim-red', 'pilgrim-blue']);
    // (Placed on the frame they are made: nobody stands at the world's origin for a frame.)
    for (const b of s.bodies) expect(b.at).not.toBeNull();
    let frames = 0;
    while (s.scene.running && frames < 2000) {
      const st = infectAt(s.scene.t);
      s.bodies.forEach((b, v) => {
        const p = st.victims[v].pose;
        if (!p) { expect(b.disposed, `victim ${v} at ${s.scene.t}`).toBe(true); return; }
        expect(b.disposed).toBe(false);
        expect([b.at!.x, b.at!.z, b.at!.yaw]).toEqual([p.x, p.z, p.yaw]);
        expect(b.glowed).toBe(st.victims[v].k);
      });
      s.step(1 / 30);
      frames++;
    }
    for (const b of s.bodies) { expect(b.disposed).toBe(true); expect(b.updates).toBeGreaterThan(500); }
  });

  it('each plays the scene\'s clips: a living man\'s run, a fall and a getting-up played once and fitted to their time', () => {
    const s = setup();
    s.untilRunning(); s.untilOver();
    const [a, b] = s.bodies;
    expect(LIVING.run).toBe('running|run');
    expect(a.played).toEqual([
      { clip: 'running|run', once: false, fit: undefined }, { clip: 'fall', once: true, fit: FALL_S }, { clip: 'lie', once: false, fit: undefined }, { clip: 'stand', once: true, fit: RISE_S },
    ]);
    expect(b.played.map((p) => p.clip)).toEqual(['running|run', 'idle', 'fall', 'lie', 'stand']);
  });

  it('runs with his feet planted: the run is played at the pace the scene moves him', () => {
    const s = setup();
    s.untilRunning();
    s.step(2);
    const pace = (v: 0 | 1) => { const p0 = infectAt(1).victims[v].pose!, p1 = infectAt(2).victims[v].pose!; return Math.hypot(p1.x - p0.x, p1.z - p0.z); };
    // (B has further to come in the same time: his legs go faster.)
    expect(pace(1)).toBeGreaterThan(pace(0));
    expect(s.bodies[1].speed).toBeGreaterThan(s.bodies[0].speed);
    expect(s.bodies[0].speed / s.bodies[1].speed).toBeCloseTo(pace(0) / pace(1), 2);
    expect(s.bodies[0].speed).toBeGreaterThan(1);
  });

  it('lies on the ground, not at standing height: sunk as he falls, down while he lies, up again as he rises', () => {
    const s = setup();
    s.untilRunning();
    s.step(CATCH_S - 0.5);
    expect(s.bodies[0].at!.y).toBe(GROUND);
    s.step(0.5 + FALL_S / 2);
    expect(s.bodies[0].at!.y).toBeLessThan(GROUND - 0.1);
    expect(s.bodies[0].at!.y).toBeGreaterThan(GROUND + GROUNDED.fall!);
    s.step(FALL_S / 2 + 1);
    expect(s.bodies[0].at!.y).toBeCloseTo(GROUND + GROUNDED.lie!, 5);
    // (B is held on his feet all this while.)
    expect(s.bodies[1].at!.y).toBe(GROUND);
    s.step(TURN_S - (CATCH_S + FALL_S + 1) - RISE_S / 2);
    const rising = s.bodies[0].at!.y;
    expect(rising).toBeGreaterThan(GROUND + GROUNDED.lie! + 0.1);
    expect(rising).toBeLessThan(GROUND - 0.1);
    expect(GROUNDED).toEqual({ lie: -0.85, fall: -0.6, bite: -0.45 });
  });

  it('each stays plain in the text: a mask from his bite, as plain as the overwrite has left him, taken off when he is gone', () => {
    const s = setup();
    s.untilRunning();
    expect(s.masks.length).toBe(2);
    s.masks.forEach((m, v) => {
      expect(m.root).toBe(s.bodies[v].root);
      expect(m.opts.reach).toBe(REACH);
      expect(m.opts.amount()).toBe(1);
      const bite = infectAt(0).victims[v].bite, from = m.opts.from!() as Vector3;
      expect([from.x, from.y, from.z]).toEqual([bite.x, GROUND + bite.h, bite.z]);
    });
    expect(REACH).toBeCloseTo(1.9, 6);
    s.step(CATCH_S + BITE_S / 2);
    for (const v of [0, 1] as const) {
      expect(s.masks[v].opts.amount()).toBeCloseTo(1 - infectAt(s.scene.t).victims[v].k, 9);
      expect(s.masks[v].opts.amount()).toBeGreaterThan(0.4);
      expect(s.masks[v].opts.amount()).toBeLessThan(0.6);
    }
    s.step(BITE_S / 2 + 0.5);
    for (const m of s.masks) { expect(m.opts.amount()).toBe(0); expect(m.on).toBe(true); }
    s.untilOver();
    for (const m of s.masks) expect(m.on).toBe(false);
    expect(s.masks.length).toBe(2);
  });
});

describe('the spilled letters', () => {
  it('burst out of each bite on the scene\'s schedule, and the pool fades when it is over', () => {
    const s = setup();
    s.untilRunning();
    s.step(CATCH_S - 0.1);
    expect(s.bursts.length).toBe(0);
    s.untilOver();
    const due = infectOutputs(0, TURN_S).filter((o) => o.kind === 'spill');
    expect(s.bursts.length).toBe(due.length);
    expect(s.bursts.length).toBe(2 * Math.round(BITE_S / SPILL_BURST.every));
    s.bursts.forEach((b, i) => {
      const o = due[i];
      expect([b.x, b.z, b.n]).toEqual([o.x, o.z, SPILL_BURST.n]);
      expect(b.y).toBeCloseTo(GROUND + (o as { h: number }).h, 9);
      // (The ground it lands on is the yard's, asked of the world.)
      expect(b.ground).toBe(GROUND);
      expect(b.t).toBeGreaterThanOrEqual(o.t);
      expect(b.t).toBeLessThan(o.t + 0.05);
    });
    expect(s.fades).toEqual([SPILL_FADE]);
    expect(SPILL_FADE).toBe(4);
    expect(s.spillSteps()).toBeGreaterThan(500);
  });

  it('are capped by the Quality level, told when it changes', () => {
    const s = setup({ quality: 'low' });
    s.step(1);
    expect(s.levels).toEqual(['low']);
    s.flags.quality = 'high';
    s.step(1);
    expect(s.levels).toEqual(['low', 'high']);
  });
});

describe('how it ends', () => {
  it('nobody stops it: exactly two more typos, the pilgrims themselves, stand where they lay; everything is cleared up', () => {
    const s = setup();
    s.untilRunning();
    expect(s.said).toEqual(CUE ? [CUE] : []);
    expect(s.untilOver()).toBe(true);
    expect(TURNED).toEqual(['typo-red', 'typo-blue']);
    expect(kinds(s.mobs)).toEqual(['typo', 'typo-teal', 'typo-gold', 'typo-red', 'typo-blue']);
    const turned = infectOutputs(0, TURN_S).filter((o) => o.kind === 'turned');
    s.mobs.slice(3).forEach((m, v) => {
      expect([m.x, m.z]).toEqual([SPOTS[v].x, SPOTS[v].z]);
      expect(m.yaw).toBe((turned[v] as { yaw: number }).yaw);
      expect(m.hunt).toBe(HUNT);
      expect(m.script).toBeNull();
    });
    expect(s.paid).toEqual([]);
    expect(s.despawned).toEqual([]);
    for (const b of s.bodies) expect(b.disposed).toBe(true);
    for (const m of s.masks) expect(m.on).toBe(false);
    expect(s.scene.t).toBe(-1);
    expect(s.scene.state()).toBeNull();
    // Nothing more comes of it afterwards.
    s.step(30);
    expect(s.mobs.length).toBe(5);
    expect(s.fades).toEqual([SPILL_FADE]);
  });

  it('both of B\'s holders killed in time: he lives, thanks the player and pays once; no typo is made of him', () => {
    const s = setup();
    s.untilRunning();
    s.step(CATCH_S + 1.5);
    s.mobs[1].alive = false;
    s.step(1);
    s.mobs[2].alive = false;
    expect(s.untilOver()).toBe(true);
    expect(s.said.filter((t) => t === SAVED)).toEqual([SAVED]);
    expect(SAVED).toMatch(/pilgrim lives/i);
    expect(s.paid).toEqual([SAVE_COINS.first]);
    expect(kinds(s.mobs)).toEqual(['typo', 'typo-teal', 'typo-gold', 'typo-red']);
    // (He ran off before he was taken away: the scene lasted as long as his leaving.)
    expect(s.bodies[1].played.map((p) => p.clip)).toEqual(['running|run', 'idle', 'running|run']);
    expect(s.bodies[1].disposed).toBe(true);
    expect(s.masks[1].on).toBe(false);
  });

  it('only one of B\'s holders killed: he turns all the same', () => {
    const s = setup();
    s.untilRunning();
    s.step(CATCH_S + 1.5);
    s.mobs[1].alive = false;
    s.untilOver();
    expect(s.paid).toEqual([]);
    expect(kinds(s.mobs).slice(3)).toEqual(['typo-red', 'typo-blue']);
  });

  it('A\'s biter provoked in time saves A; a second pilgrim saved pays less', () => {
    const s = setup();
    s.untilRunning();
    s.step(CATCH_S + 2);
    s.mobs[0].hp -= 1;
    s.mobs[1].alive = false;
    s.mobs[2].alive = false;
    s.untilOver();
    expect(s.paid).toEqual([SAVE_COINS.first, SAVE_COINS.again]);
    expect(s.said.filter((t) => t === SAVED).length).toBe(2);
    expect(s.mobs.length).toBe(3);
    // (The provoked one is an ordinary typo from then on: not scripted, not taken away.)
    expect(s.mobs[0].script).toBeNull();
    expect(s.despawned).toEqual([]);
  });

  it('too late (the overwrite past 0.65): no thanks, no coins, he turns', () => {
    const s = setup();
    s.untilRunning();
    s.step(CATCH_S + BITE_S * 0.8);
    for (const m of s.mobs.slice(0, 3)) m.alive = false;
    s.untilOver();
    expect(s.paid).toEqual([]);
    expect(kinds(s.mobs).slice(3)).toEqual(['typo-red', 'typo-blue']);
  });

  it('a player far from the gorge when a pilgrim is saved hears nothing of it and is not paid', () => {
    const s = setup();
    s.untilRunning();
    s.players.push({ ...NEAR, down: false });
    moveTo(s.players[0], OUT);
    s.step(CATCH_S + 1.5);
    s.mobs[0].alive = false;
    s.untilOver();
    expect(s.paid).toEqual([]);
    expect(s.said.filter((t) => t === SAVED)).toEqual([]);
  });
});

describe('cut short', () => {
  /** A scene in its bite, letters spilled on the ground. */
  const biting = (o: Opts = {}) => { const s = setup(o); s.untilRunning(); s.step(CATCH_S + 2); return s; };
  const released = (s: ReturnType<typeof setup>) => {
    expect(s.scene.running).toBe(false);
    for (const m of s.mobs) expect(m.script).toBeNull();
    for (const b of s.bodies) expect(b.disposed).toBe(true);
    for (const m of s.masks) expect(m.on).toBe(false);
    expect(s.fades).toEqual([SPILL_FADE]);
    expect(s.sent.at(-1)).toEqual(['end', undefined]);
  };

  it('everyone leaves the realm: scripts cleared, bodies and masks gone, the spill drying, its typos taken out of the world', () => {
    const s = biting();
    moveTo(s.players[0], OUT);
    s.step(1 / 30);
    released(s);
    expect(s.despawned.length).toBe(3);
    // Nothing is turned afterwards, and nobody is paid.
    s.step(40);
    expect(s.mobs.length).toBe(3);
    expect(s.paid).toEqual([]);
    expect(s.bursts.every((b) => b.t <= CATCH_S + 2.1)).toBe(true);
  });

  it('one leaves and a friend stays: it plays on', () => {
    const s = biting();
    s.players.push({ ...NEAR, down: false });
    moveTo(s.players[0], OUT);
    s.step(1);
    expect(s.scene.running).toBe(true);
  });

  it('the whole party down: over, its biters ordinary typos among them', () => {
    const s = biting();
    s.players[0].down = true;
    s.step(1 / 30);
    released(s);
    expect(s.despawned.length).toBe(0);
  });

  it('the typo wave starts: over at once, the yard is the wave\'s', () => {
    const s = biting();
    s.flags.wave = true;
    s.step(1 / 30);
    released(s);
    expect(s.despawned.length).toBe(0);
  });

  it('a PvP match starts: over', () => {
    const s = biting();
    s.flags.versus = true;
    s.step(1 / 30);
    released(s);
  });

  it('cut short, the next still waits its 75 to 110 seconds', () => {
    const s = biting();
    s.players[0].down = true;
    s.step(1 / 30);
    s.players[0].down = false;
    s.step(INFECT_EVERY[0] - 1, 0.1);
    expect(s.scene.running).toBe(false);
    s.step(INFECT_EVERY[1] - INFECT_EVERY[0] + 2, 0.1);
    expect(s.scene.running).toBe(true);
  });

  it('the typos one scene left standing idle are cleared away as the next begins; one in a fight is left to it', () => {
    const s = setup();
    s.untilRunning(); s.untilOver();
    expect(s.mobs.length).toBe(5);
    s.mobs[4].aggro = true;
    s.mobs[3].alive = false;
    s.untilRunning();
    expect(s.despawned).toEqual([s.mobs[0], s.mobs[1], s.mobs[2]]);
    expect(s.mobs.length).toBe(8);
  });

  it('the realm left empty between scenes: what the last one left is taken out of the world', () => {
    const s = setup();
    s.untilRunning(); s.untilOver();
    s.step(1);
    expect(s.despawned.length).toBe(0);
    moveTo(s.players[0], OUT);
    s.step(0.1);
    expect(s.despawned.length).toBe(5);
  });
});

describe('co-op', () => {
  it('the host tells its friends: the start with its clock and the biters\' ids, each biter lost with its time, a save, the end', () => {
    const s = setup();
    s.untilRunning();
    const began = s.clock.now;
    expect(s.sent).toEqual([['start', [r2(began), 100, 101, 102]]]);
    s.step(CATCH_S + 1);
    s.mobs[0].alive = false;
    s.step(1 / 30);
    s.mobs[1].hp -= 5;
    s.step(1 / 30);
    const [down, provoked] = s.sent.slice(1);
    expect(down[0]).toBe('down');
    expect(down[1]![0]).toBe(0);
    expect(down[1]![1]).toBeCloseTo(CATCH_S + 1, 1);
    // (Said to two places, as the wire keeps them: every screen has the very same number.)
    expect(down[1]![1]).toBe(r2(down[1]![1]));
    expect(provoked[0]).toBe('provoked');
    expect(provoked[1]![0]).toBe(1);
    // Said once each, whatever comes after.
    s.mobs[1].hp -= 5;
    s.mobs[2].alive = false;
    s.untilOver();
    expect(s.sent.filter(([st]) => st === 'down').length).toBe(2);
    expect(s.sent.filter(([st]) => st === 'provoked').length).toBe(1);
    expect(s.sent.filter(([st]) => st === 'saved')).toEqual([['saved', [0, 0]], ['saved', [1, 1]]]);
    expect(s.sent.at(-1)).toEqual(['end', undefined]);
    expect(s.sent.filter(([st]) => st === 'start').length).toBe(1);
  });

  /** A host and a guest on one clock; the host's words reach the guest as the wire carries them (two places). */
  function pair() {
    const clock = { now: 500 };
    const host = setup({ clock });
    const guest = setup({ guest: true, clock });
    let from = 0;
    const deliver = () => { for (; from < host.sent.length; from++) { const [st, at] = host.sent[from]; guest.scene.worldEvent(st, at?.map(r2)); } };
    /** The guest's copies of the host's mobs, by the host's ids. */
    const mirror = () => { for (const m of host.mobs) if (!guest.mobs.some((g) => g.netId === m.netId)) guest.mobs.push({ ...m, script: null, yaw: 0, pos: { x: 0, z: 0 } }); };
    const step = (seconds: number, dt = 0.25, each?: () => void) => {
      for (let t = 0; t < seconds - 1e-9; t += dt) {
        each?.();
        clock.now += dt;
        host.scene.update(dt);
        mirror();
        deliver();
        guest.scene.update(dt);
      }
    };
    return { host, guest, step, clock };
  }

  it('a guest plays the host\'s scene for the eye: the same bodies in the same places, the same masks and spill, the same clips on the same three typos', () => {
    const p = pair();
    for (let i = 0; i < 400 && !p.host.scene.running; i++) p.step(0.25);
    expect(p.host.scene.running).toBe(true);
    expect(p.guest.scene.running).toBe(true);
    expect(p.guest.bodies.map((b) => b.model)).toEqual(['pilgrim-red', 'pilgrim-blue']);
    expect(p.guest.masks.length).toBe(2);
    let frames = 0;
    while (p.host.scene.running && frames < 400) {
      expect(p.guest.scene.t).toBe(p.host.scene.t);
      p.guest.bodies.forEach((b, v) => { expect(b.at).toEqual(p.host.bodies[v].at); expect(b.disposed).toBe(p.host.bodies[v].disposed); });
      for (let i = 0; i < 3; i++) {
        const script = p.host.mobs[i].script, copy = p.guest.mobs[i];
        expect(copy.script).toEqual(script);
        // (Its copy of a biter stands where the scene has it, not a tenth of a second behind on the wire.)
        if (script) { expect(copy.pos).toEqual({ x: script.x, z: script.z }); expect(copy.yaw).toBe(script.yaw); }
      }
      p.step(0.25, 0.25, frames === 30 ? () => { p.host.mobs[1].alive = false; p.host.mobs[2].hp -= 9; } : undefined);
      frames++;
    }
    expect(p.guest.scene.running).toBe(false);
    expect(p.guest.bursts.map((b) => [b.x, b.z, b.n])).toEqual(p.host.bursts.map((b) => [b.x, b.z, b.n]));
    expect(p.guest.fades).toEqual([SPILL_FADE]);
    for (const b of p.guest.bodies) expect(b.disposed).toBe(true);
    for (const m of p.guest.masks) expect(m.on).toBe(false);
    for (const m of p.guest.mobs) expect(m.script).toBeNull();
    // B was saved on the host: the guest was thanked and paid by the host's word, once.
    expect(p.host.paid).toEqual([SAVE_COINS.first]);
    expect(p.guest.paid).toEqual([SAVE_COINS.first]);
    expect(p.guest.said.filter((t) => t === SAVED).length).toBe(1);
  });

  it('a guest never calls a typo up, never sends a word, and pays only on the host\'s word', () => {
    const p = pair();
    for (let i = 0; i < 400 && !p.host.scene.running; i++) p.step(0.25);
    const made = p.guest.mobs.length;
    let called = 0;
    p.guest.deps.combat.callUp = () => { called++; return null; };
    // (Its own copies of the biters die here before the host has said so: nothing is decided on this screen.)
    p.step(CATCH_S + 1);
    for (const m of p.guest.mobs) m.alive = false;
    for (let i = 0; i < 200 && p.host.scene.running; i++) p.step(0.25);
    expect(called).toBe(0);
    expect(p.guest.mobs.length).toBe(made + 2);
    expect(p.guest.sent).toEqual([]);
    expect(p.guest.paid).toEqual([]);
    expect(p.guest.despawned).toEqual([]);
    expect(kinds(p.host.mobs).slice(3)).toEqual(['typo-red', 'typo-blue']);
  });

  it('a guest who joins half way lands in the same place and is told nothing that is already over', () => {
    const clock = { now: 800 };
    const g = setup({ guest: true, clock });
    g.scene.worldEvent('start', [clock.now - (CATCH_S + 3), 7, 8, 9]);
    g.step(0.25, 0.25);
    expect(g.scene.running).toBe(true);
    expect(g.scene.t).toBeCloseTo(CATCH_S + 3.25, 9);
    expect(g.bodies[0].at).toMatchObject({ x: SPOTS[0].x, z: SPOTS[0].z });
    expect(g.bursts.length).toBeLessThanOrEqual(2);
    for (let i = 0; i < 200 && g.scene.running; i++) g.step(0.25, 0.25);
    expect(g.bursts.length).toBe(infectOutputs(CATCH_S + 3, TURN_S).filter((o) => o.kind === 'spill').length);
    // Played out by its own clock, the host's end not yet heard: the turned are the host's to make, not this screen's.
    expect(g.scene.running).toBe(false);
    expect(g.mobs).toEqual([]);
    expect(g.sent).toEqual([]);
    for (const b of g.bodies) expect(b.disposed).toBe(true);
  });

  it('a late joiner replayed the start and then each biter lost since has the scene as it stands (review 6)', () => {
    const clock = { now: 800 };
    const g = setup({ guest: true, clock });
    for (const id of [7, 8, 9]) g.mobs.push({ alive: true, hp: 240, netId: id, yaw: 0, script: null, def: ENEMY_DEFS.typo, x: 0, z: 0, hunt: 0, gone: false, pos: { x: 1, z: 2 } });
    // (As the host keeps them for whoever comes late, NetGame.keepWev: the start, then each biter's word; never the thanks.)
    g.scene.worldEvent('start', [clock.now - (CATCH_S + 3), 7, 8, 9]);
    g.scene.worldEvent('down', [1, CATCH_S + 1]);
    g.scene.worldEvent('provoked', [2, CATCH_S + 1.5]);
    g.step(0.25, 0.25);
    const st = g.scene.state()!;
    expect(st.inputs.map((i) => [i.kind, i.biter, i.t])).toEqual([['biterDown', 1, CATCH_S + 1], ['biterProvoked', 2, CATCH_S + 1.5]]);
    // B's two holders are out and he is free, on this screen too (saved, once the text has gone back out of him);
    // A's biter still has him.
    expect(st.biters.map((b) => b.out)).toEqual([null, 'down', 'provoked']);
    expect(st.victims.map((v) => v.phase)).toEqual(['bitten', 'freed']);
    expect(g.mobs.map((m) => !!m.script)).toEqual([true, false, false]);
    g.step(3, 0.25);
    expect(g.scene.state()!.victims.map((v) => v.fate)).toEqual(['open', 'saved']);
    // (No coins for what was done before they came: the save's word is the host's, said once, to those there.)
    for (let i = 0; i < 200 && g.scene.running; i++) g.step(0.25, 0.25);
    expect(g.paid).toEqual([]);
  });

  it('a guest is thanked once for each pilgrim, however often the word comes, with the coins the host counted', () => {
    const clock = { now: 800 };
    const g = setup({ guest: true, clock });
    g.scene.worldEvent('start', [clock.now, 7, 8, 9]);
    g.step(CATCH_S + 1, 0.25);
    g.scene.worldEvent('saved', [1, 3]);
    g.scene.worldEvent('saved', [1, 3]);
    expect(g.paid).toEqual([SAVE_COINS.again]);
    g.scene.worldEvent('saved', [0, 0]);
    g.scene.worldEvent('saved', [2, 0]);
    g.scene.worldEvent('saved', [0, 0.5]);
    g.scene.worldEvent('saved', [0]);
    expect(g.paid).toEqual([SAVE_COINS.again, SAVE_COINS.first]);
    expect(g.said.filter((t) => t === SAVED).length).toBe(2);
  });

  it('a kept word replayed to a late joiner is nothing: an old start, a save or a biter lost with no scene on this screen', () => {
    const clock = { now: 800 };
    const g = setup({ guest: true, clock });
    g.scene.worldEvent('start', [clock.now - infectEnd() - 1, 7, 8, 9]);
    g.scene.worldEvent('saved', [0, 0]);
    g.scene.worldEvent('down', [0, 6]);
    g.scene.worldEvent('end');
    g.scene.worldEvent('start', [Number.NaN, 7, 8, 9]);
    g.scene.worldEvent('start', [clock.now]);
    g.scene.worldEvent('start');
    g.step(1);
    expect(g.scene.running).toBe(false);
    expect(g.bodies.length).toBe(0);
    expect(g.paid).toEqual([]);
    expect(g.said).toEqual([]);
  });

  it('the host\'s end cuts a guest\'s scene short, cleanly; a guest out of the gorge is not paid for a save there', () => {
    const clock = { now: 800 };
    const g = setup({ guest: true, clock });
    g.mobs.push({ alive: true, hp: 240, netId: 7, yaw: 0, script: null, def: ENEMY_DEFS.typo, x: 0, z: 0, hunt: 0, gone: false, pos: { x: 1, z: 2 }, held: true });
    g.scene.worldEvent('start', [clock.now, 7, 8, 9]);
    g.step(CATCH_S + 1, 0.25);
    expect(g.mobs[0].script).not.toBeNull();
    // (In this guest's own hands it stays there: the grip has it, until the host says it was carried off.)
    expect(g.mobs[0].pos).toEqual({ x: 1, z: 2 });
    moveTo(g.players[0], OUT);
    g.scene.worldEvent('down', [0, CATCH_S + 0.5]);
    g.scene.worldEvent('saved', [0, 0]);
    expect(g.paid).toEqual([]);
    g.scene.worldEvent('end');
    expect(g.scene.running).toBe(false);
    expect(g.mobs[0].script).toBeNull();
    for (const b of g.bodies) expect(b.disposed).toBe(true);
    for (const m of g.masks) expect(m.on).toBe(false);
    expect(g.fades).toEqual([SPILL_FADE]);
    expect(g.despawned).toEqual([]);
  });

  it('the host heeds no word from the session (nobody but the host decides)', () => {
    const s = setup({ at: FAR });
    s.scene.worldEvent('start', [s.clock.now, 7, 8, 9]);
    s.scene.worldEvent('saved', [0, 0]);
    s.step(1);
    expect(s.scene.running).toBe(false);
    expect(s.paid).toEqual([]);
  });

  it('the session over mid-scene: a guest\'s view of the old host\'s scene is taken down', () => {
    const clock = { now: 800 };
    const g = setup({ guest: true, clock });
    g.scene.worldEvent('start', [clock.now, 7, 8, 9]);
    g.step(2, 0.25);
    expect(g.scene.running).toBe(true);
    g.flags.guest = false;
    g.step(0.25, 0.25);
    expect(g.scene.running).toBe(false);
    for (const b of g.bodies) expect(b.disposed).toBe(true);
    expect(g.sent).toEqual([]);
  });
});

describe('the handle for a probe', () => {
  it('start() forces a scene now, wherever the player is and whatever the clock says; t and state() read it', () => {
    const s = setup({ at: FAR });
    expect(s.scene.t).toBe(-1);
    expect(s.scene.state()).toBeNull();
    expect(s.scene.start()).toBe(true);
    expect(s.scene.running).toBe(true);
    expect(s.scene.t).toBe(0);
    s.step(CATCH_S + 1);
    const st = s.scene.state()!;
    expect(st.t).toBeCloseTo(CATCH_S + 1, 1);
    expect(st.phase).toBe('bite');
    expect(st.guest).toBe(false);
    expect(st.victims.map((v) => v.phase)).toEqual(['bitten', 'held']);
    expect(st.victims[0].k).toBeGreaterThan(0);
    expect(st.biters.map((b) => b.scripted)).toEqual([true, true, true]);
    expect(st.biters.map((b) => b.clip)).toEqual(['bite', 'grab', 'grab']);
    // Forced again mid-scene: the old one is cleared away first.
    expect(s.scene.start()).toBe(true);
    expect(s.scene.t).toBe(0);
    expect(s.bodies.length).toBe(4);
    expect(s.bodies[0].disposed).toBe(true);
    expect(s.bodies[2].disposed).toBe(false);
    expect(s.masks.filter((m) => m.on).length).toBe(2);
  });

  it('start() with nobody on their feet in the gorge does nothing (it would be cut short at once)', () => {
    const out = setup({ at: OUT });
    expect(out.scene.start()).toBe(false);
    expect(out.mobs.length).toBe(0);
    const down = setup();
    down.players[0].down = true;
    expect(down.scene.start()).toBe(false);
    expect(down.sent).toEqual([]);
  });

  it('nextIn says how long until the next is due (null until somebody has come by the pond)', () => {
    const s = setup({ at: FAR });
    s.step(1);
    expect(s.scene.nextIn).toBeNull();
    moveTo(s.players[0], NEAR);
    s.step(1 / 30);
    expect(s.scene.nextIn).toBeGreaterThan(FIRST[0] - 0.1);
    expect(s.scene.nextIn).toBeLessThanOrEqual(FIRST[1]);
    s.untilRunning(); s.untilOver();
    expect(s.scene.nextIn).toBeGreaterThanOrEqual(INFECT_EVERY[0] - 0.1);
    expect(s.scene.nextIn).toBeLessThanOrEqual(INFECT_EVERY[1]);
  });

  it('cancel() stops it', () => {
    const s = setup();
    s.untilRunning();
    s.scene.cancel();
    expect(s.scene.running).toBe(false);
    for (const b of s.bodies) expect(b.disposed).toBe(true);
  });
});
