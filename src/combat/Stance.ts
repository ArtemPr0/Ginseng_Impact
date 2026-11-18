/**
 * How a mob gets about on the legs it has left (playtest 2026-11-18: "if the skeleton has one leg then he should
 * bounce on one leg, if both legs are gone then he should fall onto the ground and crawl to the player and hit him with
 * one arm"). Pure poses: Enemy turns them into bone aims (directions in the body's frame: forward, up, its left).
 */
export type Gait = 'walk' | 'hop' | 'crawl';
export type Dir = readonly [number, number, number];

export function gaitOf(lost: ReadonlySet<string>): Gait {
  const n = (lost.has('leftLeg') ? 1 : 0) + (lost.has('rightLeg') ? 1 : 0);
  return n === 0 ? 'walk' : n === 1 ? 'hop' : 'crawl';
}

/**
 * One-legged hopping, as a body really does it (playtest 2026-11-18, third round: "way too fast ... as if he actually
 * only had one leg"): no spring in a bony leg, so every hop is a whole effort. It sinks onto the leg (knee and hip
 * bend, the chest tips over the knee, the arms swing back), drives up off it (the arms throw forward and up), is in the
 * air for a third of the cycle with the knee a little tucked, then lands on the ball of the foot and lets the knee give
 * to soak it up before the next one. It only travels while it is in the air.
 */
export const HOP = {
  /** Seconds a hop, crouch to crouch. */
  cycle: 0.8,
  /** Metres covered per hop, and how high it leaves the ground at the top (m). */
  stride: 0.72,
  height: 0.21,
  /** How low the crouch takes its hips (m), and how far its chest tips over the knee then (rad). */
  sink: 0.11,
  pitch: 0.32,
  /** Roll (rad) over the standing leg; the stump's thigh lifts forward. */
  lean: 0.12,
  /** Seconds between small balancing hops while it stands. */
  balance: 2.6,
  /** Where each part of the cycle ends: crouch, push, flight (then the landing). */
  crouch: 0.34, push: 0.46, flight: 0.82,
} as const;

/** Its pace along the ground hopping (m/s). */
export function hopSpeed(): number {
  return HOP.stride / HOP.cycle;
}

export interface HopPose {
  /** Hips over (or, crouched, under) where they stand (m). */
  lift: number;
  /** Standing knee's bend, 0 straight to 1 deep. */
  knee: number;
  /** The chest tipped forward (rad). */
  pitch: number;
  /** Arms: -1 swung back, 1 thrown forward and up. */
  arms: number;
  /** Share of the hop's travel now (mean 1 over the cycle; 0 whenever the foot is down). */
  travel: number;
}

const ease = (k: number) => k * k * (3 - 2 * k);

/** The hop at cycle fraction `u` (0..1, 0 standing, as it starts to sink). */
export function hopPose(u: number): HopPose {
  u = ((u % 1) + 1) % 1;
  const air = HOP.flight - HOP.push;
  if (u < HOP.crouch) {
    const c = ease(u / HOP.crouch);
    return { lift: -HOP.sink * c, knee: c, pitch: HOP.pitch * c, arms: -c, travel: 0 };
  }
  if (u < HOP.push) {
    const e = ease((u - HOP.crouch) / (HOP.push - HOP.crouch));
    return { lift: -HOP.sink * (1 - e), knee: 1 - e * 0.85, pitch: HOP.pitch * (1 - 0.6 * e), arms: -1 + 2 * e, travel: 0 };
  }
  if (u < HOP.flight) {
    const f = (u - HOP.push) / air;
    return { lift: 4 * HOP.height * f * (1 - f), knee: 0.15 + 0.15 * Math.sin(Math.PI * f), pitch: HOP.pitch * 0.4, arms: 1 - 0.6 * f, travel: 1 / air };
  }
  const l = (u - HOP.flight) / (1 - HOP.flight);
  const give = Math.sin(Math.PI * l);
  // (Back to standing straight by the end, where the next crouch starts from.)
  return { lift: -HOP.sink * 0.7 * give, knee: 0.15 * (1 - l) + 0.75 * give, pitch: HOP.pitch * 0.4 * (1 - l) + 0.18 * give, arms: 0.4 * (1 - l), travel: 0 };
}

/** What it strikes with, for the limbs it has left. */
export type Attack = 'arm' | 'kick' | 'butt' | 'bite';

export function attackOf(lost: ReadonlySet<string>): Attack {
  const armless = ['left', 'right'].every((sd) => lost.has(`${sd}Arm`) || lost.has(`${sd}Hand`));
  if (!armless) return 'arm';
  const gait = gaitOf(lost);
  return gait === 'walk' ? 'kick' : gait === 'hop' ? 'butt' : 'bite';
}

/** How hard it hits with what it strikes with: arms by how many are left (Sever.maimMult), a kick nearly full, a butt or a bite well. */
export function blowMult(lost: ReadonlySet<string>): number {
  const a = attackOf(lost);
  if (a === 'kick') return 0.85;
  if (a !== 'arm') return 0.6;
  const n = ['left', 'right'].filter((sd) => lost.has(`${sd}Arm`) || lost.has(`${sd}Hand`)).length;
  return n === 0 ? 1 : 0.65;
}

/** Thigh and shin directions (body frame) of a front kick at `k` (0..1) through its wind-up or blow, and the body's lean back (rad, negative). */
export function kickLeg(phase: 'windup' | 'attack', k: number): { thigh: Dir; shin: Dir; lean: number } {
  const w = Math.min(1, Math.max(0, k));
  const mix = (a: Dir, b: Dir, t: number) => unit(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
  const DOWN: Dir = [0.05, -1, 0];
  // Chambered: the knee up to the hip, the foot tucked under it.
  const CH_T: Dir = [0.85, -0.25, 0], CH_S: Dir = [0.05, -1, 0];
  // Out: the leg straight at the hero, a little above the hip.
  const OUT_T: Dir = [0.95, 0.05, 0], OUT_S: Dir = [0.97, 0.15, 0];
  if (phase === 'windup') return { thigh: mix(DOWN, CH_T, w), shin: mix(DOWN, CH_S, w), lean: -0.22 * w };
  return { thigh: mix(CH_T, OUT_T, w), shin: mix(CH_S, OUT_S, w), lean: -0.22 - 0.1 * w };
}

/** Where a limbless body's head points (body frame) biting: reared back and up on the wind-up, darted forward and down on the bite. */
export function biteHead(phase: 'windup' | 'attack', k: number): Dir {
  const w = Math.min(1, Math.max(0, k));
  const REST: Dir = [0.75, 0.66, 0], BACK: Dir = [0.3, 0.95, 0], SNAP: Dir = [0.95, -0.2, 0];
  const [a, b] = phase === 'windup' ? [REST, BACK] : [BACK, SNAP];
  return unit(a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w);
}

/**
 * No arms and no legs: it worms along on its ribs, an inchworm's heave (playtest 2026-11-18, third round: "he crawls
 * using his torso and does damage by biting"). Phase `p` (rad, one heave per 2π): the chest rears up and hunches, then
 * throws itself forward and down, sliding only as it lunges, rolling side to side as it goes.
 */
export function wriggle(p: number): { rear: number; travel: number; roll: number } {
  const u = ((p / (Math.PI * 2)) % 1 + 1) % 1;
  // Up over 0.55 of the heave, the lunge in the rest.
  const rear = u < 0.55 ? 0.32 * ease(u / 0.55) : 0.32 * (1 - ease((u - 0.55) / 0.45));
  const travel = u < 0.55 ? 0 : (Math.sin(Math.PI * (u - 0.55) / 0.45) * Math.PI / 2) / 0.45;
  return { rear, travel, roll: 0.12 * Math.sin(p) };
}

export const CRAWL = {
  /** How far it tips onto its front (rad: not quite flat, the chest propped on its arms). */
  pitch: 1.42,
  /** Seconds to fall from standing onto its front. */
  fall: 0.45,
  /** Metres it drags itself per pull of an arm. */
  stride: 0.5,
  /** Its reach lying down (m, from its hips): it strikes closer than standing. */
  reach: 1.45,
  /** The chest lifts this much (rad) as it rears up to strike. */
  rear: 0.3,
} as const;

/** Pitch onto its front `t` seconds after losing its last leg: gravity (slow, then fast), a small rebound, flat. */
export function crawlPitch(t: number): number {
  if (t <= 0) return 0;
  if (t < CRAWL.fall) { const k = t / CRAWL.fall; return CRAWL.pitch * k * k; }
  const b = t - CRAWL.fall;
  return CRAWL.pitch - 0.08 * Math.exp(-b * 9) * Math.sin(b * 26);
}

const REACH = { upper: [0.8, -0.35, 0.3], fore: [0.65, -0.75, 0.1] } as const;
const PULL = { upper: [-0.05, -0.92, 0.38], fore: [-0.25, -0.95, 0.15] } as const;
const RAISED = { upper: [-0.15, 0.95, 0.25], fore: [0.35, 0.9, 0.05] } as const;
const SLAM = { upper: [0.92, -0.3, 0.12], fore: [0.85, -0.5, 0.05] } as const;

function unit(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/**
 * One arm of a crawler at crawl phase `phase` (0 reached out, π pulled back; the other arm runs half a cycle behind),
 * on `side` (1 its left, -1 its right). `strike` with `k` (0..1) blends in the striking arm's wind-up (raised high) or
 * blow (slammed forward and down at the hero).
 */
export function crawlArm(phase: number, side: 1 | -1, strike: 'windup' | 'attack' | null, k: number): { upper: Dir; fore: Dir } {
  const t = (1 - Math.cos(phase)) / 2;
  // Back to the front with the hand off the ground; the pull drags along it.
  const lift = Math.max(0, -Math.sin(phase)) * 0.5;
  let u = REACH.upper.map((v, i) => v + (PULL.upper[i] - v) * t);
  let f = REACH.fore.map((v, i) => v + (PULL.fore[i] - v) * t);
  u[1] += lift * 0.6;
  f[1] += lift * 0.4;
  u = unit(u[0], u[1], u[2]);
  f = unit(f[0], f[1], f[2]);
  if (strike) {
    const to = strike === 'windup' ? RAISED : SLAM;
    const w = Math.min(1, Math.max(0, k));
    u = u.map((v, i) => v + (to.upper[i] - v) * w);
    f = f.map((v, i) => v + (to.fore[i] - v) * w);
  }
  const upper = unit(u[0], u[1], u[2] * side);
  const fore = unit(f[0], f[1], f[2] * side);
  return { upper, fore };
}
