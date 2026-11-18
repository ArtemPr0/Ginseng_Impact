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

export const HOP = {
  /** Metres covered per hop, and how high a travelling hop leaves the ground (m). */
  stride: 0.55,
  height: 0.26,
  /** Hops a second standing still (balancing on one leg, it never quite stops). */
  idle: 1.6,
  /** Roll (rad) over the standing leg; the stump's thigh lifts forward. */
  lean: 0.12,
} as const;

/** Phase speed (rad/s; one hop per π) at `speed` m/s along the ground. */
export function hopRate(speed: number): number {
  return Math.PI * (HOP.idle + speed / HOP.stride);
}

/** Lift (m) at hop phase `p`: off the ground between landings, small hops in place, full ones on the move. */
export function hopLift(p: number, speed: number): number {
  return Math.abs(Math.sin(p)) * HOP.height * Math.min(1, 0.3 + speed / 2.2);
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
