/**
 * "Typos infect" in the running game (round 11, reel Dg-6zsGzvl-): the scene by the Glyph Gorge's dark pond, driven.
 * TypoInfect is its whole state as a pure function of the time and of what became of the biters; this owns the bodies.
 * The three who bite are real typos called up through the fight (CombatSystem.callUp), held to the scene's poses by
 * Enemy.script; the two pilgrims are bodies of their own in the gorge's group, kept plain in the text by PlainMask
 * until the overwrite takes them; the red letters that spill from the bite are LetterSpill's. A pilgrim nobody saved is swapped for a real
 * typo in his own body; one saved thanks the player, pays and runs off.
 *
 * Alone or as the host this runs the scene and decides everything. A guest plays the host's scene for the eye only,
 * from the host's clock and the host's word on each biter ('typo-infect' world events): it never calls a typo up,
 * never decides who is saved, and is thanked and paid on the host's word, as with the typo wave's purse.
 */
import { Vector3, type Object3D } from 'three';
import { ENEMY_DEFS, modelOf, type EnemyDef, type TypoKind } from '../data/enemies';
import { ASCII } from '../data/world';
import type { PlainOptions } from '../render/PlainMask';
import {
  BITE_S, CATCH_S, FALL_S, RISE_S, biterDown, biterProvoked, infectAt, infectEnd, infectNear, infectOutputs, nextAt, saveCoins,
  type InfectClip, type InfectInput, type InfectState, type Pose, type ScenePhase, type VictimPhase,
} from './TypoInfect';

/** The shirts of the three who bite (the tackler, then B's two holders). */
export const BITERS: readonly TypoKind[] = ['typo', 'typo-teal', 'typo-gold'];
/** What each victim is turned into (A, B), and so the body each wears while he lives. */
export const TURNED: readonly [TypoKind, TypoKind] = ['typo-red', 'typo-blue'];
export const VICTIMS: readonly [string, string] = [modelOf(ENEMY_DEFS[TURNED[0]]), modelOf(ENEMY_DEFS[TURNED[1]])];
/** Seconds from a player coming by the pond (the first time, or back to it) to the scene: shortest and longest. */
export const FIRST = [6, 10] as const;
/** How far off the scene's typos go for a player once their minds are their own (m): any typo's. */
export const HUNT = ENEMY_DEFS.typo.brain.aggroRange;
/** A victim's size for the mask (m): the farthest any part of him is from his bite. */
export const REACH = 1.9;
/** Seconds the spilled letters take to dry out once the scene is over. */
export const SPILL_FADE = 4;
/** Said as the scene begins, to a player in the gorge ('' for none): the rescue has ten seconds. */
export const CUE = 'Screams by the dark pond';
/** Said as a saved pilgrim pays. */
export const SAVED = 'The pilgrim lives. He presses coins into your hand.';

/**
 * How far under his ground a body is drawn while he plays a clip (m): the typos' borrowed moves are rotation-only, so
 * the hips of a man lying, falling or crouched stay at standing height and he would float. The victims' bodies are
 * lowered by it here; the biters through Enemy.script's `dy`. To tune by eye.
 */
export const GROUNDED: Partial<Record<InfectClip, number>> = { lie: -0.85, fall: -0.6, bite: -0.45 };
/** Seconds a victim's offset takes to reach its clip's: the whole of a fall and of a getting-up, else GROUND_QUICK. */
export const GROUND_OVER: Partial<Record<InfectClip, number>> = { fall: FALL_S, stand: RISE_S };
export const GROUND_QUICK = 0.3;
/** What a living pilgrim plays for a scene's clip: his own rig's run (a man's), before the typos' bent one. */
export const LIVING: Partial<Record<InfectClip, string>> = { run: 'running|run', walk: 'walking|walk' };
/** A victim's one-shots, each played through in exactly the scene's time for it (s). */
export const FIT: Partial<Record<InfectClip, number>> = { fall: FALL_S, stand: RISE_S };
/**
 * Metres a second a pilgrim's own run covers at its own speed (Meshy's Running: 1.56 body heights a second, 1.75 m
 * tall), and how much faster or slower it may be played to keep his feet planted at the pace the scene moves him.
 */
export const RUN_PACE = 2.73;
export const RUN_RATE = [0.7, 1.9] as const;

type Place = { x: number; z: number };
const inRealm = (p: Place): boolean => Math.hypot(p.x - ASCII.x, p.z - ASCII.z) < ASCII.radius;
/** To two places, as the wire keeps a world event's numbers: every screen works from the very same one. */
const r2 = (v: number): number => Math.round(v * 100) / 100;
const BITE_END = CATCH_S + BITE_S;

/** What the scene holds a typo by (Enemy.script, with the crouch's `dy`). */
export interface InfectScript { x: number; z: number; yaw: number; clip: string; once?: boolean; dy?: number }

/** As much of a mob as the scene reads and sets (combat/Enemy). */
export interface InfectMob {
  readonly alive: boolean;
  readonly hp: number;
  /** What its life is scaled by (co-op, New Game+): changes as friends come and go. */
  readonly hpScale?: number;
  /** Its id in a session (the host's, the same on every screen). */
  readonly netId: number;
  yaw: number;
  script: InfectScript | null;
  /** In a fight of its own (after a player). */
  readonly aggro?: boolean;
  /** Carried off by a hero, or thrown. */
  readonly held?: boolean;
  readonly thrown?: unknown;
  /** Where it is (a guest's copy is put at the scene's own place: see drive). */
  readonly pos?: { x: number; z: number };
}

/** A victim's body: a rig in the gorge's group that can be put somewhere, turned, and made to play a clip. */
export interface InfectBody {
  /** What the mask is given. */
  readonly root: Object3D;
  /** `yaw`: the way he faces, (cos, sin), as a mob's. */
  place(x: number, y: number, z: number, yaw: number): void;
  /** Asked every frame for a looped clip (its `speed` may change), once for a one-shot (`fit`: its length in seconds). */
  play(clip: string, once?: boolean, speed?: number, fit?: number): void;
  /** How far he has gone to text, 0..1: he takes a typo's own light with it, so the text of him reads. */
  glow?(k: number): void;
  update(dt: number): void;
  dispose(): void;
}

export interface TypoInfectDeps {
  /** The fight's side of it (CombatSystem). */
  combat: {
    callUp(def: EnemyDef, x: number, z: number, hunt: number): InfectMob | null;
    /** Takes a mob out of the world for good; false when it is not in the world just now (put away for a match). */
    despawn(e: InfectMob): boolean;
    present(e: InfectMob): boolean;
    enemyByNet(id: number): InfectMob | undefined;
  };
  /** The bodies that stay plain in the text (Renderer.plainMask). */
  mask: { add(root: Object3D, opts: PlainOptions): () => void };
  /** The red letters spilling from the bites (LetterSpill): each burst is one spurt of `n` from the wound at `at`. */
  spill: {
    burst(at: Vector3, n: number, groundAt: (x: number, z: number) => number): void;
    fade(seconds: number): void;
    update(dt: number): void;
    setQuality(level: 'high' | 'low'): void;
  };
  /** Makes a victim's body by its model id, in the gorge's group (hidden with the gorge). */
  body(model: string): InfectBody;
  /** The yard's ground under (x, z). */
  groundAt(x: number, z: number): number;
  hud: { announce(text: string, opts?: { seconds?: number; priority?: number }): void };
  /** Whether a typo of this shirt can be spawned (its body's file is there). */
  has(kind: TypoKind): boolean;
  /** Every player: this hero first, then the co-op friends; `down`: fallen and waiting to be got up. */
  players(): ReadonlyArray<{ x: number; z: number; down: boolean }>;
  quality(): 'high' | 'low';
  /** The typo wave is on (its warning, a wave, the rest between two): the yard is its own. */
  waveRunning(): boolean;
  /** A guest in a co-op session (the host runs the scene); in a PvP match (no scene). */
  guest(): boolean;
  versus(): boolean;
  /** The host's clock, in seconds (this machine's own when it hosts or plays alone). */
  now(): number;
  /** Tells the others in the session (the 'typo-infect' world event). */
  send(st: string, at?: number[]): void;
  pay(coins: number): void;
  /** Sends for the victims' bodies ahead of the scene (a player has come by the pond). */
  preload?(): void;
  rnd?: () => number;
}

interface Victim {
  body: InfectBody;
  /** Takes his mask off. */
  off: () => void;
  /** The overwrite, as the mask reads it. */
  k: number;
  /** His bite, in the world. */
  bite: Vector3;
  /** The scene's clip he is in, and his offset under the ground on its way to that clip's. */
  clip: string;
  dy: number; from: number; to: number; since: number; over: number;
  /** Where he was last frame, and the rate his run is played at. */
  x: number; z: number; seen: boolean; rate: number;
}

interface Run {
  /** Played for the eye only, from the host's word. */
  guest: boolean;
  /** Seconds in, and where the last frame's outputs ended. */
  t: number;
  prev: number;
  /** The host's clock at its start. */
  startAt: number;
  inputs: InfectInput[];
  /** The three biters: their ids in the session, the mobs (a guest finds its copies by id as they arrive). */
  ids: number[];
  mobs: Array<InfectMob | null>;
  scripts: [InfectScript, InfectScript, InfectScript];
  /** Host: the most life each biter has had in the scene (lifeOf), and whether its leaving has been told. */
  hp: number[];
  out: boolean[];
  victims: Array<Victim | null>;
  /** A guest: thanked for this victim already. */
  paid: [boolean, boolean];
}

/** What a probe reads (state()). */
export interface InfectView {
  t: number;
  phase: ScenePhase;
  guest: boolean;
  inputs: InfectInput[];
  victims: Array<{ phase: VictimPhase; k: number; fate: string; clip: string | null; x: number | null; z: number | null; dy: number; body: boolean }>;
  biters: Array<{ out: string | null; clip: string | null; scripted: boolean; alive: boolean; hp: number; id: number }>;
}

const _at = new Vector3();
/** A mob's life with its scale taken out: a friend leaving the session scales every mob's life down, and that is no blow. */
const lifeOf = (e: InfectMob): number => e.hp / (e.hpScale || 1);
/** The least a biter's life must drop by to count as a blow (the rescale rounds to a whole point of life). */
const BLOW = 0.75;
const blank = (): InfectScript => ({ x: 0, z: 0, yaw: 0, clip: 'idle', once: false, dy: 0 });

export class TypoInfectScene {
  /** Seconds this has run: what the next scene is counted on. */
  private clock = 0;
  /** When the next scene is due on that clock (null: no player has come by the pond yet). */
  private next: number | null = null;
  private wasNear = false;
  private run: Run | null = null;
  /** The typos this called up that still stand (biters let go, pilgrims turned): cleared away when the realm empties, and the idle ones as the next scene begins. */
  private strays: InfectMob[] = [];
  /** Pilgrims saved so far (the first pays best). */
  private saves = 0;
  private level: 'high' | 'low' | null = null;
  private readonly rnd: () => number;

  constructor(private readonly d: TypoInfectDeps) {
    this.rnd = d.rnd ?? Math.random;
  }

  get running(): boolean {
    return this.run !== null;
  }

  /** Seconds into the scene (-1: none is playing). */
  get t(): number {
    return this.run ? this.run.t : -1;
  }

  /** Seconds until the next scene is due (null: nobody has come by the pond; 0: due, waiting for someone there). */
  get nextIn(): number | null {
    return this.next === null ? null : Math.max(0, this.next - this.clock);
  }

  /** True when every actor has a body to wear. */
  private canRun(): boolean {
    const d = this.d;
    return BITERS.every((k) => d.has(k)) && TURNED.every((k) => d.has(k));
  }

  /**
   * Forces a scene now, whatever the clock says and however far from the pond the players are (a probe's handle); one
   * already playing is cleared away first. False: a guest, a PvP match, a body not made yet, or nobody on their feet
   * in the Gorge to play it to (it would be cut short on the next step).
   */
  start(): boolean {
    if (!this.d.players().some((p) => inRealm(p) && !p.down)) return false;
    return this.begin();
  }

  /** Stops the scene that is playing, cleanly. */
  cancel(): void {
    this.end(true);
  }

  /** The scene as it stands, for a probe (null: none is playing). */
  state(): InfectView | null {
    const run = this.run;
    if (!run) return null;
    const st = infectAt(run.t, run.inputs);
    return {
      t: run.t, phase: st.phase, guest: run.guest, inputs: run.inputs.slice(),
      victims: st.victims.map((v, i) => ({ phase: v.phase, k: v.k, fate: v.fate, clip: v.pose?.clip ?? null, x: v.pose?.x ?? null, z: v.pose?.z ?? null, dy: run.victims[i]?.dy ?? 0, body: !!run.victims[i] })),
      biters: st.biters.map((b, i) => {
        const e = run.mobs[i];
        return { out: b.out, clip: b.pose?.clip ?? null, scripted: !!e && e.script === run.scripts[i], alive: !!e?.alive, hp: e?.hp ?? 0, id: e?.netId ?? run.ids[i] };
      }),
    };
  }

  /** Per step. */
  update(dt: number): void {
    const d = this.d;
    this.clock += dt;
    const level = d.quality();
    if (level !== this.level) { this.level = level; d.spill.setQuality(level); }
    d.spill.update(dt);
    const guest = d.guest();
    // (The session began or ended under a scene: it was the other role's, and goes.)
    if (this.run && this.run.guest !== guest) this.end(false);
    if (guest) {
      if (this.run) this.play(this.run, Math.max(0, d.now() - this.run.startAt), dt);
      return;
    }
    let near = false, here = 0, standing = 0;
    for (const p of d.players()) {
      if (infectNear(p.x, p.z)) near = true;
      if (inRealm(p)) { here++; if (!p.down) standing++; }
    }
    // Nobody left standing in the realm, the wave's turn, a match: over.
    if (this.run && (standing === 0 || d.versus() || d.waveRunning())) this.end(true);
    const run = this.run;
    if (run) {
      this.watch(run);
      this.play(run, run.t + dt, dt);
      return;
    }
    this.tidy(here);
    // Someone has come by the pond: the bodies are sent for, and the scene keeps these few seconds off.
    if (near && !this.wasNear) {
      this.next = Math.max(this.next ?? 0, this.clock + FIRST[0] + this.rnd() * (FIRST[1] - FIRST[0]));
      d.preload?.();
    }
    this.wasNear = near;
    if (near && this.next !== null && this.clock >= this.next && !d.versus() && !d.waveRunning()) this.begin();
  }

  /** Between scenes: its dead are forgotten (they burn away by themselves), and the realm left empty takes the rest. */
  private tidy(here: number): void {
    const s = this.strays;
    for (let i = s.length - 1; i >= 0; i--) if (!s[i].alive || (here === 0 && this.d.combat.despawn(s[i]))) s.splice(i, 1);
  }

  private begin(): boolean {
    const d = this.d;
    if (d.guest() || d.versus() || !this.canRun()) return false;
    this.end(true);
    // What the last scene left standing about idle is cleared off the stage; one in a fight is left to it.
    this.strays = this.strays.filter((e) => e.alive && (!!e.aggro || !d.combat.despawn(e)));
    const st = infectAt(0);
    const mobs: InfectMob[] = [];
    for (let i = 0; i < 3; i++) {
      const p = st.biters[i].pose!;
      const e = d.combat.callUp(ENEMY_DEFS[BITERS[i % BITERS.length]], p.x, p.z, HUNT);
      if (!e) {
        for (const m of mobs) d.combat.despawn(m);
        this.next = nextAt(this.clock, this.rnd);
        return false;
      }
      e.yaw = p.yaw;
      mobs.push(e);
    }
    this.strays.push(...mobs);
    const run = this.run = this.make(false, r2(d.now()), mobs.map((e) => e.netId), mobs, 0);
    d.send('start', [run.startAt, ...run.ids]);
    const me = d.players()[0];
    if (CUE && me && inRealm(me)) d.hud.announce(CUE, { seconds: 3 });
    this.play(run, 0, 0);
    return true;
  }

  /** A scene `t` seconds in: the victims' bodies made and masked (one already turned or gone has none). */
  private make(guest: boolean, startAt: number, ids: number[], mobs: Array<InfectMob | null>, t: number): Run {
    const d = this.d;
    const st = infectAt(t);
    const victims = st.victims.map((vs, v): Victim | null => {
      if (!vs.pose) return null;
      const body = d.body(VICTIMS[v]);
      const b = vs.bite;
      const vic: Victim = {
        body, off: () => {}, k: vs.k, bite: new Vector3(b.x, d.groundAt(b.x, b.z) + b.h, b.z),
        clip: '', dy: 0, from: 0, to: 0, since: 0, over: 0, x: 0, z: 0, seen: false, rate: 1,
      };
      vic.off = d.mask.add(body.root, { amount: () => 1 - vic.k, from: () => vic.bite, reach: REACH, mark: 'turning' });
      return vic;
    });
    return {
      guest, t, prev: t, startAt, inputs: [], ids, mobs, scripts: [blank(), blank(), blank()],
      hp: mobs.map((e) => (e ? lifeOf(e) : 0)), out: [false, false, false], victims, paid: [false, false],
    };
  }

  /** Host: what has become of each biter since the last frame. Killed (or gone from the world): down. Hit, or carried off: let go at once, provoked. */
  private watch(run: Run): void {
    if (run.t >= BITE_END) return;
    const d = this.d;
    for (let i = 0; i < 3; i++) {
      if (run.out[i]) continue;
      const e = run.mobs[i];
      if (!e) continue;
      const down = !e.alive || !d.combat.present(e);
      // (Measured from the most it has had in the scene: a burn that takes a little every frame adds up to a blow.)
      const life = lifeOf(e);
      if (life > run.hp[i]) run.hp[i] = life;
      const provoked = !down && (life < run.hp[i] - BLOW || !!e.held || !!e.thrown);
      if (!down && !provoked) continue;
      run.out[i] = true;
      // (Never after this frame's time: it is out of the scene from this very frame on, on every screen.)
      const t = Math.floor(run.t * 100) / 100;
      run.inputs.push(down ? biterDown(i, t) : biterProvoked(i, t));
      if (e.script === run.scripts[i]) e.script = null;
      d.send(down ? 'down' : 'provoked', [i, t]);
    }
  }

  /** One frame of a scene at `t`: everyone posed, the letters spilled, the turned swapped, the saved thanked. */
  private play(run: Run, t: number, dt: number): void {
    const d = this.d;
    const step = t - run.t;
    run.t = t;
    const st = infectAt(t, run.inputs);
    this.drive(run, st);
    for (let v = 0; v < 2; v++) {
      const vic = run.victims[v];
      if (!vic) continue;
      const vs = st.victims[v];
      if (!vs.pose) { this.remove(run, v); continue; }
      vic.k = vs.k;
      this.pose(vic, vs.pose, step, dt);
      vic.body.glow?.(vs.k);
      vic.body.update(dt);
    }
    for (const o of infectOutputs(run.prev, t, run.inputs, VICTIMS)) {
      if (o.kind === 'spill') d.spill.burst(_at.set(o.x, d.groundAt(o.x, o.z) + o.h, o.z), o.n, d.groundAt);
      else if (o.kind === 'saved') { if (!run.guest) this.saved(o.victim); }
      else {
        this.remove(run, o.victim);
        if (run.guest) continue;
        // He is a typo now: a real one, in his own body, where he stood up.
        const e = d.combat.callUp(ENEMY_DEFS[TURNED[o.victim]], o.x, o.z, HUNT);
        if (e) { e.yaw = o.yaw; this.strays.push(e); }
      }
    }
    // (A guest's clock may step back a hair as its estimate of the host's settles: nothing is put out twice.)
    run.prev = Math.max(run.prev, t);
    if (st.done) this.end(true);
  }

  /** Each biter held to its pose (the same script object, refilled: nothing is made per frame), or let go. */
  private drive(run: Run, st: InfectState): void {
    for (let i = 0; i < 3; i++) {
      let e = run.mobs[i];
      // (A guest's copy of the host's typo comes over the wire in its own time.)
      if (!e && run.guest) e = run.mobs[i] = this.d.combat.enemyByNet(run.ids[i]) ?? null;
      if (!e) continue;
      const s = run.scripts[i];
      const p = run.out[i] ? null : st.biters[i].pose;
      if (p && e.alive) {
        s.x = p.x; s.z = p.z; s.yaw = p.yaw; s.clip = p.clip; s.once = !!p.once; s.dy = GROUNDED[p.clip] ?? 0;
        e.script = s;
        // A guest's copy is drawn where the scene has it, not where the wire last had it: a tenth of a second behind
        // the pilgrim it is tackling otherwise (the host's own is put there by its script).
        if (run.guest && e.pos && !e.held) { e.pos.x = p.x; e.pos.z = p.z; e.yaw = p.yaw; }
      } else if (e.script === s) e.script = null;
    }
  }

  /** A victim put at his pose: on the ground (sunk as his clip needs), turned, his clip playing. */
  private pose(vic: Victim, p: Pose, step: number, dt: number): void {
    const changed = p.clip !== vic.clip;
    if (changed) {
      vic.clip = p.clip;
      vic.from = vic.dy;
      vic.to = GROUNDED[p.clip] ?? 0;
      vic.over = GROUND_OVER[p.clip] ?? GROUND_QUICK;
      vic.since = 0;
    } else vic.since += dt;
    const u = vic.over > 0 ? Math.min(1, vic.since / vic.over) : 1;
    vic.dy = vic.from + (vic.to - vic.from) * u * u * (3 - 2 * u);
    // His run at the pace he is moved, so his feet stay where they land.
    let rate = 1;
    if (p.clip === 'run') {
      if (vic.seen && step > 1e-6) vic.rate = Math.min(RUN_RATE[1], Math.max(RUN_RATE[0], Math.hypot(p.x - vic.x, p.z - vic.z) / step / RUN_PACE));
      rate = vic.rate;
    }
    vic.x = p.x; vic.z = p.z; vic.seen = true;
    vic.body.place(p.x, this.d.groundAt(p.x, p.z) + vic.dy, p.z, p.yaw);
    const clip = LIVING[p.clip] ?? p.clip;
    // (A one-shot is started once and holds its last frame; a loop is asked for every frame, as its rate may move.)
    if (!p.once) vic.body.play(clip, false, rate);
    else if (changed) vic.body.play(clip, true, 1, FIT[p.clip]);
  }

  /** A victim's body and mask taken away (he is turned, or has run off, or the scene is over). */
  private remove(run: Run, v: number): void {
    const vic = run.victims[v];
    if (!vic) return;
    run.victims[v] = null;
    vic.off();
    vic.body.dispose();
  }

  /** Host: a pilgrim is saved. Everyone is told; whoever is in the gorge is thanked. */
  private saved(v: 0 | 1): void {
    const before = this.saves++;
    this.d.send('saved', [v, before]);
    this.thank(before);
  }

  /** The thanks on this screen, for a hero in the gorge: the line and the coins. */
  private thank(before: number): void {
    const d = this.d;
    const me = d.players()[0];
    if (!me || !inRealm(me)) return;
    d.hud.announce(SAVED, { seconds: 4 });
    d.pay(saveCoins(before));
  }

  /**
   * The scene is over (played out, or cut short): the biters are their own again, the bodies and masks go, the spilled
   * letters dry out, and (host) the next is counted from now. `tell`: the host says so to its friends.
   */
  private end(tell: boolean): void {
    const run = this.run;
    if (!run) return;
    this.run = null;
    for (let i = 0; i < 3; i++) { const e = run.mobs[i]; if (e && e.script === run.scripts[i]) e.script = null; }
    for (let v = 0; v < 2; v++) this.remove(run, v);
    this.d.spill.fade(SPILL_FADE);
    if (run.guest) return;
    this.next = nextAt(this.clock, this.rnd);
    if (tell) this.d.send('end');
  }

  /**
   * A 'typo-infect' world event from the session, heeded by a guest only (the host decides everything): 'start' [the
   * host's clock at its start, the three biters' ids], 'down' / 'provoked' [which biter, how far in], 'saved' [which
   * victim, how many were saved before him], 'end'. A word about a scene this screen has none of (a kept word
   * replayed to a late joiner, a start long over) is nothing.
   */
  worldEvent(st: string, at?: number[]): void {
    const d = this.d;
    if (!d.guest()) return;
    const run = this.run?.guest ? this.run : null;
    switch (st) {
      case 'start': {
        if (!at || at.length < 4 || !at.every((v) => Number.isFinite(v))) return;
        const t = d.now() - at[0];
        // (Not one already over, nor one timed by a clock this screen cannot make sense of.)
        if (!(t > -2) || t >= infectEnd()) return;
        this.end(false);
        const from = Math.max(0, t);
        this.run = this.make(true, at[0], at.slice(1, 4), [null, null, null], from);
        break;
      }
      case 'down':
      case 'provoked': {
        const i = at?.[0], t = at?.[1];
        if (!run || (i !== 0 && i !== 1 && i !== 2) || t === undefined || !Number.isFinite(t) || t < 0) return;
        run.inputs.push(st === 'down' ? biterDown(i, t) : biterProvoked(i, t));
        break;
      }
      case 'saved': {
        const v = at?.[0], before = at?.[1];
        if (!run || (v !== 0 && v !== 1) || before === undefined || !Number.isInteger(before) || before < 0 || run.paid[v]) return;
        run.paid[v] = true;
        this.saves = Math.max(this.saves, before + 1);
        this.thank(before);
        break;
      }
      case 'end':
        if (run) this.end(false);
        break;
      default: break;
    }
  }
}
