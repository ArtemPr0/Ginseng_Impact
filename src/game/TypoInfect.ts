/**
 * Typos infect (reel Dg-6zsGzvl-, "typos infect ... To ASCII"): in the Glyph Gorge's dark yard by the black pond, two
 * people in full colour run in. A glyph-drawn zombie runs the first down from behind and tackles him; he goes down
 * head over heels and it crouches over him biting. The second runs into two more, who hold him upright between them.
 * Red letter-blocks pop out of the bites and pool round the bodies, and each victim's own colours are overwritten by
 * glyphs from the bite outward until he is all text; he lies a heap, gets up, and shambles off a zombie. A player who
 * stops a victim's biters in time saves him.
 *
 * This is the scene's whole state as a pure function of the seconds since it began and of what happened to the
 * biters (InfectInput), so every machine, and a co-op guest who joins half way with the same clock and the same
 * list, is in the same phase. The driver (not here) owns the bodies: it places each actor at its pose (a mob through
 * Enemy.script), feeds each victim's `k` to PlainMask (amount = 1 - k, from = the bite) and has LetterSpill spurt for
 * each `spill` it is handed, swaps a `turned` victim for a real zombie, and pays out for a `saved` one.
 *
 * Yaws are the mobs' own: the world direction (cos yaw, sin yaw). North is -z.
 */

/** The black pond the scene plays beside, and how near (m) a player must be for it to play at all. */
export const POND = { x: -1014, z: 3036 } as const;
export const INFECT_NEAR = 45;
/** Seconds from one scene's end to the next one's start, shortest and longest. */
export const INFECT_EVERY = [75, 110] as const;

/** The victims run into the yard; from here the two who wait step in. */
export const RUN_S = 4;
/** A is tackled and B caught: the bites begin. */
export const CATCH_S = 5.2;
/** How long the biting lasts: each victim's overwrite goes 0 to 1 over it. */
export const BITE_S = 8;
/** All text: he lies a heap, then gets up. */
export const LIE_S = 3;
export const RISE_S = 2.4;
/** When a victim nobody saved is turned (18.6 s). */
export const TURN_S = CATCH_S + BITE_S + LIE_S + RISE_S;
/** Going down takes this long (A at the tackle, B when he is let go). */
export const FALL_S = 0.9;
/** A victim whose biters are all gone while his overwrite is under this is saved. */
export const SAVE_K = 0.65;
/** Saved: the overwrite goes back to nothing over this, then the `saved` event. */
export const RECEDE_S = 2;
/** Saved: he stands thanking this long, then runs back out the way he came in this long. */
export const THANKS_S = 4;
export const LEAVE_S = 5;
/** Letters spurting out of each bite (LetterSpill): a spurt of `n` every `every` seconds, a pulse. */
export const SPILL_BURST = { n: 9, every: 0.5 } as const;
/** Coins for a save: the first one, and each after. */
export const SAVE_COINS = { first: 25, again: 8 } as const;

/** Where the victims come in, and where each ends up: A tackled (0), B held (1). */
export const START = { x: -1034, z: 3046 } as const;
export const SPOTS = [{ x: -1016.5, z: 3042.5 }, { x: -1011, z: 3041.5 }] as const;
/** What the outputs call each victim's body unless the driver names its own (model ids). */
export const VICTIM_BODIES: readonly [string, string] = ['victim-a', 'victim-b'];

/** The clips the scene asks of its actors (the mobs' ClipName keys, some of them the zombie's own). */
export const INFECT_CLIPS = ['run', 'fall', 'lie', 'stand', 'bite', 'grab', 'walk', 'idle'] as const;
export type InfectClip = (typeof INFECT_CLIPS)[number];

/** Where an actor stands, which way it faces and what it plays (`once`: played through and held, not looped). */
export interface Pose { x: number; z: number; yaw: number; clip: InfectClip; once?: boolean }

/** What happened to a biter, `t` seconds into the scene: killed, or hit and turned on the player. Either way it is out. */
export interface InfectInput { t: number; kind: 'biterDown' | 'biterProvoked'; biter: number }
export const biterDown = (biter: number, t: number): InfectInput => ({ t, kind: 'biterDown', biter });
export const biterProvoked = (biter: number, t: number): InfectInput => ({ t, kind: 'biterProvoked', biter });

export type ScenePhase = 'run' | 'chase' | 'bite' | 'lie' | 'rise' | 'after';
/**
 * A victim's own phase. Not saved: run, fall (A) or held (B), bitten, lie, rise, turned. Saved: freed (the overwrite
 * receding), thanks, leave, gone.
 */
export type VictimPhase = 'run' | 'fall' | 'bitten' | 'held' | 'lie' | 'rise' | 'turned' | 'freed' | 'thanks' | 'leave' | 'gone';

export interface VictimState {
  phase: VictimPhase;
  /** How far the glyphs have overwritten him, 0..1 (PlainMask's amount is 1 - k). */
  k: number;
  /** Where he is and what he plays; null once he is turned (a real zombie stands there now) or gone. */
  pose: Pose | null;
  /** The bite the overwrite spreads from and the letters spill out of: world x, z, and its height over the ground there. */
  bite: { x: number; z: number; h: number };
  fate: 'open' | 'saved' | 'turned';
}

export interface BiterState {
  /** Whose biter it is. */
  victim: 0 | 1;
  /** Why it left the scene early, if it did. */
  out: 'down' | 'provoked' | null;
  /** Where the scene wants it; null once it is out or the bite is over: its own mind again. */
  pose: Pose | null;
}

export interface InfectState {
  /** The scene's clock, whatever became of anyone. */
  phase: ScenePhase;
  victims: [VictimState, VictimState];
  biters: [BiterState, BiterState, BiterState];
  /** Nobody is left to pose: the driver clears up and waits for nextAt. */
  done: boolean;
}

export type InfectOutput =
  | { kind: 'spill'; t: number; victim: 0 | 1; x: number; z: number; h: number; n: number }
  | { kind: 'saved'; t: number; victim: 0 | 1; body: string; x: number; z: number }
  | { kind: 'turned'; t: number; victim: 0 | 1; body: string; x: number; z: number; yaw: number };

const BITE_END = CATCH_S + BITE_S;
const LIE_END = BITE_END + LIE_S;

type P2 = { readonly x: number; readonly z: number };
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const yawTo = (from: P2, to: P2): number => Math.atan2(to.z - from.z, to.x - from.x);
/** `p` moved `along` metres the way `yaw` points and `side` metres to its right-hand side (+z when facing +x). */
const off = (p: P2, yaw: number, along: number, side: number): P2 => ({ x: p.x + Math.cos(yaw) * along - Math.sin(yaw) * side, z: p.z + Math.sin(yaw) * along + Math.cos(yaw) * side });
const between = (a: P2, b: P2, u: number, yaw: number, clip: InfectClip): Pose => (u >= 1 ? { x: b.x, z: b.z, yaw, clip } : { x: lerp(a.x, b.x, u), z: lerp(a.z, b.z, u), yaw, clip });

/** Where each victim starts (B a couple of strides ahead of A) and the way each runs. */
const STARTS: readonly [P2, P2] = [START, { x: START.x + 1.4, z: START.z - 1.2 }];
const RUN_YAW: readonly [number, number] = [yawTo(STARTS[0], SPOTS[0]), yawTo(STARTS[1], SPOTS[1])];
/** Whose biter each is: the first is A's, the other two B's. */
const VICTIM_OF: readonly [0, 1, 1] = [0, 1, 1];

/** A's bite: on the ground, at the neck of a man fallen forward. B's: at a standing man's neck, on his first holder's side. */
const BITES: readonly [VictimState['bite'], VictimState['bite']] = [
  { ...off(SPOTS[0], RUN_YAW[0], 0.55, 0), h: 0.35 },
  { ...off(SPOTS[1], RUN_YAW[1], 0, -0.12), h: 1.45 },
];

/** The tackler: starts this far behind A, has him by the back at the catch, then crouches at his side by the bite. */
const CHASE_GAP = 6;
const CHASE_FROM = off(STARTS[0], RUN_YAW[0], -CHASE_GAP, 0);
const TACKLE = off(SPOTS[0], RUN_YAW[0], -0.45, 0);
const CROUCH = off(SPOTS[0], RUN_YAW[0], 0.5, 0.6);
/** The two who wait: where they stand until RUN_S, and where each holds B (one either side, a little ahead of him). */
const FLANK: readonly [P2, P2] = [off(SPOTS[1], RUN_YAW[1], 0.15, -0.6), off(SPOTS[1], RUN_YAW[1], 0.15, 0.6)];
const LURK: readonly [P2, P2] = [off(FLANK[0], RUN_YAW[1], 2.2, -1), off(FLANK[1], RUN_YAW[1], 2.2, 1)];

/** How far the overwrite has risen by `t` if nobody stops it (exactly 1 from the bite's end: all text, nothing left plain). */
const rising = (t: number): number => (t >= BITE_END ? 1 : clamp01((t - CATCH_S) / BITE_S));

interface Plan {
  /** When each biter left early (Infinity: it did not), and why. */
  out: [number, number, number];
  why: Array<'down' | 'provoked' | null>;
  /** When each victim's last biter left (Infinity: one stayed to the end), and whether that was in time. */
  alone: [number, number];
  saved: [boolean, boolean];
}

/** What the inputs come to. The earliest word on each biter counts; none counts once the bite is over. */
function planOf(inputs: readonly InfectInput[]): Plan {
  const out: Plan['out'] = [Infinity, Infinity, Infinity];
  const why: Plan['why'] = [null, null, null];
  for (const e of inputs) {
    const i = e.biter;
    if (!(i === 0 || i === 1 || i === 2) || !(e.t < BITE_END)) continue;
    const t = Math.max(0, e.t);
    // (At the same instant, dead outranks provoked: the order the news came in never matters.)
    if (t < out[i] || (t === out[i] && e.kind === 'biterDown')) { out[i] = t; why[i] = e.kind === 'biterDown' ? 'down' : 'provoked'; }
  }
  const alone: Plan['alone'] = [out[0], Math.max(out[1], out[2])];
  return { out, why, alone, saved: [rising(alone[0]) < SAVE_K && alone[0] < BITE_END, rising(alone[1]) < SAVE_K && alone[1] < BITE_END] };
}

/** A saved victim's times: the `saved` event, when he is on his feet and thanking, when he sets off, when he is gone. */
function savedTimes(v: 0 | 1, alone: number): { savedAt: number; upAt: number; leaveAt: number; goneAt: number } {
  const savedAt = alone + RECEDE_S;
  // (A on the ground gets up first; B, or an A never tackled, is on his feet already, at his spot from the catch.)
  const down = v === 0 && alone >= CATCH_S;
  const upAt = down ? savedAt + RISE_S : Math.max(savedAt, CATCH_S);
  const leaveAt = upAt + THANKS_S;
  return { savedAt, upAt, leaveAt, goneAt: leaveAt + LEAVE_S };
}

function victimAt(v: 0 | 1, t: number, plan: Plan): VictimState {
  const spot = SPOTS[v], yaw = RUN_YAW[v], bite = BITES[v];
  const alone = plan.alone[v], saved = plan.saved[v];
  const at = (clip: InfectClip, once = false): Pose => (once ? { x: spot.x, z: spot.z, yaw, clip, once } : { x: spot.x, z: spot.z, yaw, clip });
  const running = t < CATCH_S ? between(STARTS[v], spot, t / CATCH_S, yaw, 'run') : null;
  if (saved) {
    const { savedAt, upAt, leaveAt, goneAt } = savedTimes(v, alone);
    // (Exactly 0 from the `saved` event on: nothing of him is text any more.)
    const k = t < alone ? rising(t) : t >= savedAt ? 0 : rising(alone) * clamp01(1 - (t - alone) / RECEDE_S);
    const fate = t >= savedAt ? 'saved' : 'open';
    if (t >= goneAt) return { phase: 'gone', k: 0, pose: null, bite, fate };
    if (t >= leaveAt) return { phase: 'leave', k: 0, pose: between(spot, STARTS[v], (t - leaveAt) / LEAVE_S, yaw + Math.PI, 'run'), bite, fate };
    if (running) return { phase: 'run', k, pose: running, bite, fate };
    const phase: VictimPhase = t >= savedAt ? 'thanks' : t >= alone ? 'freed' : v === 1 ? 'held' : t < CATCH_S + FALL_S ? 'fall' : 'bitten';
    if (v === 1 || alone < CATCH_S) return { phase, k, pose: at('idle'), bite, fate };
    // A, tackled: down until the overwrite has gone, then up.
    const pose = t < CATCH_S + FALL_S ? at('fall', true) : t < savedAt ? at('lie') : t < upAt ? at('stand', true) : at('idle');
    return { phase, k, pose, bite, fate };
  }
  const k = rising(t);
  if (t >= TURN_S) return { phase: 'turned', k: 1, pose: null, bite, fate: 'turned' };
  if (running) return { phase: 'run', k, pose: running, bite, fate: 'open' };
  if (t >= LIE_END) return { phase: 'rise', k, pose: at('stand', true), bite, fate: 'open' };
  // (Bitten only while a biter is on him: left alone too late, he lies or drops where he is and turns by himself.)
  const bittenUntil = Math.min(BITE_END, alone);
  if (v === 0) {
    if (t < CATCH_S + FALL_S) return { phase: 'fall', k, pose: at('fall', true), bite, fate: 'open' };
    return { phase: t < bittenUntil ? 'bitten' : 'lie', k, pose: at('lie'), bite, fate: 'open' };
  }
  if (t < bittenUntil) return { phase: 'held', k, pose: at('idle'), bite, fate: 'open' };
  if (t < bittenUntil + FALL_S) return { phase: 'fall', k, pose: at('fall', true), bite, fate: 'open' };
  return { phase: 'lie', k, pose: at('lie'), bite, fate: 'open' };
}

function biterAt(i: 0 | 1 | 2, t: number, plan: Plan): BiterState {
  const victim = VICTIM_OF[i];
  if (t >= plan.out[i]) return { victim, out: plan.why[i], pose: null };
  if (t >= BITE_END) return { victim, out: null, pose: null };
  if (i === 0) {
    if (t < CATCH_S) return { victim, out: null, pose: between(CHASE_FROM, TACKLE, t / CATCH_S, RUN_YAW[0], 'run') };
    // The tackle: arms round him as he goes down, round to his side; then crouched over the bite.
    if (t < CATCH_S + FALL_S) return { victim, out: null, pose: between(TACKLE, CROUCH, (t - CATCH_S) / FALL_S, RUN_YAW[0], 'grab') };
    return { victim, out: null, pose: { x: CROUCH.x, z: CROUCH.z, yaw: yawTo(CROUCH, BITES[0]), clip: 'bite' } };
  }
  const lurk = LURK[i - 1], flank = FLANK[i - 1];
  if (t < RUN_S) return { victim, out: null, pose: { x: lurk.x, z: lurk.z, yaw: yawTo(lurk, START), clip: 'idle' } };
  if (t < CATCH_S) return { victim, out: null, pose: between(lurk, flank, (t - RUN_S) / (CATCH_S - RUN_S), yawTo(lurk, flank), 'walk') };
  return { victim, out: null, pose: { x: flank.x, z: flank.z, yaw: yawTo(flank, SPOTS[1]), clip: 'grab' } };
}

const endOf = (plan: Plan): number =>
  Math.max(plan.saved[0] ? savedTimes(0, plan.alone[0]).goneAt : TURN_S, plan.saved[1] ? savedTimes(1, plan.alone[1]).goneAt : TURN_S);

/** When the scene is over for everyone: the last victim turned, or run off saved. */
export function infectEnd(inputs: readonly InfectInput[] = []): number {
  return endOf(planOf(inputs));
}

/** The scene `t` seconds in, given what has happened to the biters (in any order). */
export function infectAt(t: number, inputs: readonly InfectInput[] = []): InfectState {
  t = Math.max(0, t);
  const plan = planOf(inputs);
  const phase: ScenePhase = t < RUN_S ? 'run' : t < CATCH_S ? 'chase' : t < BITE_END ? 'bite' : t < LIE_END ? 'lie' : t < TURN_S ? 'rise' : 'after';
  return { phase, victims: [victimAt(0, t, plan), victimAt(1, t, plan)], biters: [biterAt(0, t, plan), biterAt(1, t, plan), biterAt(2, t, plan)], done: t >= endOf(plan) };
}

const NONE: InfectOutput[] = [];

/**
 * What the scene puts out after `from` and up to `to` (seconds in), in order: the spurts of letters, and each victim's one
 * `saved` or `turned`. Asked for each frame with the last frame's time as `from`, everything comes exactly once; a
 * guest who joins late starts `from` its joining time and is told nothing that is already over.
 */
export function infectOutputs(from: number, to: number, inputs: readonly InfectInput[] = [], bodies: readonly [string, string] = VICTIM_BODIES): InfectOutput[] {
  if (!(to > from)) return NONE;
  const plan = planOf(inputs);
  let out: InfectOutput[] | null = null;
  const within = (t: number): boolean => t > from && t <= to;
  for (const v of [0, 1] as const) {
    const alone = plan.alone[v], bite = BITES[v];
    // A spurt at a time while a biter is on him.
    const until = Math.min(BITE_END, alone);
    for (let j = Math.max(0, Math.floor((from - CATCH_S) / SPILL_BURST.every)); ; j++) {
      const t = CATCH_S + j * SPILL_BURST.every;
      if (t >= until || t > to) break;
      if (within(t)) (out ??= []).push({ kind: 'spill', t, victim: v, x: bite.x, z: bite.z, h: bite.h, n: SPILL_BURST.n });
    }
    if (plan.saved[v]) {
      const t = alone + RECEDE_S;
      if (within(t)) {
        const p = victimAt(v, t, plan).pose ?? SPOTS[v];
        (out ??= []).push({ kind: 'saved', t, victim: v, body: bodies[v], x: p.x, z: p.z });
      }
    } else if (within(TURN_S)) (out ??= []).push({ kind: 'turned', t: TURN_S, victim: v, body: bodies[v], x: SPOTS[v].x, z: SPOTS[v].z, yaw: RUN_YAW[v] });
  }
  return out ? out.sort((a, b) => a.t - b.t) : NONE;
}

/** When the next scene starts, the last having ended (or been due) at `now`: INFECT_EVERY on. */
export function nextAt(now: number, rnd: () => number = Math.random): number {
  return now + lerp(INFECT_EVERY[0], INFECT_EVERY[1], clamp01(rnd()));
}

/** Near enough to the pond for the scene to play (the driver starts one only while some player is). */
export function infectNear(x: number, z: number): boolean {
  return Math.hypot(x - POND.x, z - POND.z) <= INFECT_NEAR;
}

/**
 * The scene drains the text world of its colour for a hero at `hero` (main.ts): while it runs, and only within the
 * reach it plays for. It runs on once begun: one who has left it for the falls sees the Gorge in its colours.
 */
export function infectSeen(running: boolean, hero: { readonly x: number; readonly z: number }): boolean {
  return running && infectNear(hero.x, hero.z);
}

/** Coins for saving a victim, `savedBefore` having been saved already. */
export function saveCoins(savedBefore: number): number {
  return savedBefore > 0 ? SAVE_COINS.again : SAVE_COINS.first;
}
