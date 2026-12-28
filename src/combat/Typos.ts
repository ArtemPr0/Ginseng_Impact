/**
 * The typos (round 11; ztryfu's "typos wave test", DhGcxAGzOlX): the zombies of the Glyph Gorge. Pure rules, no scene:
 * what burning is and does, how fire passes from one to the next, the way round the church street's railings, how
 * often a far one's bones move, the gate every capped spawner shares, and a wave's runners. CombatSystem and Enemy
 * apply them.
 */
import type { EnemyDef } from '../data/enemies';
import { ASCII } from '../data/world';

/** A typo of any shirt (data/enemies TYPO_KINDS). */
export function isTypo(kind: string): boolean {
  return kind === 'typo' || kind.startsWith('typo-');
}

// ---- fire ----

/** A burning mob loses this share of its full health a second, in ticks this many seconds apart. */
export const BURN_DPS = 0.4;
export const BURN_TICK = 0.5;
/** Its pace while it burns (it staggers on a step or two, and drops). */
export const BURN_SLOW = 0.55;
/** Each tick it lights up to BURN_SPREAD neighbours within BURN_REACH metres. */
export const BURN_REACH = 1.4;
export const BURN_SPREAD = 2;
/** How it looks alight: its glow's colour and strength (flickering: burnGlow), and the char its own colours go toward (burnChar). */
export const BURN_LOOK = { color: 0xff6a14, intensity: 2.2, char: 0x1c0d06, charMost: 0.7, charIn: 2 } as const;
/** The small fire a burning mob leaves where it falls: tongues within `r` metres, burning `life` seconds. */
export const EMBERS = { r: 0.5, count: 2, life: [3, 5] as [number, number] } as const;

/** What the fire rules read off a mob. */
export interface Flammable {
  readonly def: { flammable?: boolean };
  readonly aura: { element: string } | null;
}

/**
 * A flammable mob carrying the blood aura is burning. The aura rides the host's mob snapshots, so every screen knows
 * it with no message of its own; Sir Aldric's blade (his element) lights one by the same rule.
 */
export function burning(e: Flammable): boolean {
  return !!e.def.flammable && e.aura?.element === 'blood';
}

/**
 * `dt` more seconds of burning for a body of `maxHp`, `acc` seconds into its current tick: the ticks that came due
 * (usually none or one) and the health they take, and what is left toward the next.
 */
export function burnTick(acc: number, dt: number, maxHp: number): { acc: number; ticks: number; damage: number } {
  const t = acc + dt;
  const ticks = Math.floor(t / BURN_TICK + 1e-9);
  return { acc: Math.max(0, t - ticks * BURN_TICK), ticks, damage: ticks * BURN_DPS * BURN_TICK * maxHp };
}

/**
 * Whom a burning body lights this tick: the nearest of `pack` within `reach` metres that can burn and do not yet (the
 * living only, never itself), `limit` at most.
 */
export function spreadTargets<T extends Flammable & { readonly pos: { x: number; z: number }; readonly alive: boolean }>(
  src: T, pack: ReadonlyArray<T>, reach = BURN_REACH, limit = BURN_SPREAD,
): T[] {
  const near: Array<{ e: T; d: number }> = [];
  for (const e of pack) {
    if (e === src || !e.alive || !e.def.flammable || burning(e)) continue;
    const d = Math.hypot(e.pos.x - src.pos.x, e.pos.z - src.pos.z);
    if (d <= reach) near.push({ e, d });
  }
  near.sort((a, b) => a.d - b.d);
  return near.slice(0, limit).map((n) => n.e);
}

/** A burning body's glow `t` seconds on (its own `seed` keeps two from flickering in step): round BURN_LOOK.intensity. */
export function burnGlow(t: number, seed: number): number {
  return BURN_LOOK.intensity * (0.86 + 0.14 * Math.sin(t * 31 + seed * 1.7) + 0.1 * Math.sin(t * 17.3 + seed * 2.9) * Math.sin(t * 7.1 + seed));
}

/** How far a body's own colours have gone to char after `seconds` alight, 0 to BURN_LOOK.charMost. */
export function burnChar(seconds: number): number {
  return Math.min(BURN_LOOK.charMost, Math.max(0, seconds) / BURN_LOOK.charIn * BURN_LOOK.charMost);
}

// ---- the church street ----

/** The railing panels' spacing and the run they stand along (world/AsciiRealm buildAscii: every 3.5 m from 22 to 46 m south of the realm's middle). */
const PANEL = 3.5;
const FIRST = ASCII.z + 22;
const LAST = FIRST + Math.floor((ASCII.z + 46 - FIRST) / PANEL) * PANEL;
/**
 * The Glyph Gorge's church street: two railings `half` metres either side of x, from z0 to z1 (the panels' ends), open
 * at both ends (the north gate by the river's mouth, the south gate before the church). A step counts as through a
 * railing within `pad` of its ends too (a body is that wide); the way round an end passes `margin` beyond it.
 */
export const STREET = { x: ASCII.x, half: 4.2, z0: FIRST - PANEL / 2, z1: LAST + PANEL / 2, pad: 0.5, margin: 1.2 } as const;

type Pt = { x: number; z: number };
const WALLS = [STREET.x - STREET.half, STREET.x + STREET.half] as const;
/** The four railing ends, each `margin` past it: the places a way round goes through. */
const CORNERS: ReadonlyArray<Pt> = WALLS.flatMap((x) => [{ x, z: STREET.z0 - STREET.margin }, { x, z: STREET.z1 + STREET.margin }]);

/** True when the straight step from a to b goes through a railing. */
function fenced(a: Pt, b: Pt): boolean {
  const lo = STREET.z0 - STREET.pad, hi = STREET.z1 + STREET.pad;
  for (const wx of WALLS) {
    const da = a.x - wx, db = b.x - wx;
    if (da * db > 0) continue;
    // Along the railing's own line: through it wherever the step overlaps its run.
    if (da === db) { if (Math.max(a.z, b.z) > lo && Math.min(a.z, b.z) < hi) return true; continue; }
    const z = a.z + (b.z - a.z) * (da / (da - db));
    if (z > lo && z < hi) return true;
  }
  return false;
}

const far = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Where a typo at `from` walks to reach `to`: `to` itself when nothing is between them; else the railing end the
 * shortest way round passes first (out by a gate from inside the street, round the last panel from beside it, round
 * both railings from field to field). Walked to and asked again, it leads on to the next and at last to `to`.
 */
export function viaStreet<T extends Pt>(from: Pt, to: T): T | Pt {
  if (!fenced(from, to)) return to;
  let best: T | Pt = to, bd = Infinity;
  for (const n of CORNERS) {
    // (Standing at an end already: on to the next, never back to this one.)
    if (far(from, n) < 0.3 || fenced(from, n)) continue;
    let tail = Infinity;
    if (!fenced(n, to)) tail = far(n, to);
    else for (const m of CORNERS) if (m !== n && !fenced(n, m) && !fenced(m, to)) tail = Math.min(tail, far(n, m) + far(m, to));
    const d = far(from, n) + tail;
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

// ---- drawing a horde ----

/** Within this many metres a horde body moves its bones every frame, in view or not. */
export const STRIDE_NEAR = 10;

/**
 * How often one of a horde moves its bones: every frame within 25 m, every second to 45 m, every third beyond or
 * whenever it is out of view. The frames it sits out are owed to its clip (Enemy.animDebt) and paid on its turn, so
 * the clip keeps its time. Within STRIDE_NEAR it is every frame whatever `inFront` says: that is one point over its
 * head, which can be off the screen while the body right by the camera fills it.
 */
export function animStride(dist: number, inFront: boolean): 1 | 2 | 3 {
  if (dist < STRIDE_NEAR) return 1;
  if (!inFront) return 3;
  return dist < 25 ? 1 : dist < 45 ? 2 : 3;
}

// ---- spawning ----

/** A capped spawner's clock: seconds to its next (it runs on below zero while the cap holds it, so a gap is filled at once). */
export interface SpawnGate { wait: number }

/**
 * One step of a capped spawner (the Alley of Graves' risen dead, the typo wave): true when one more comes now, which
 * is when its wait is over and fewer than `cap` are alive; the wait to the next is then `every()`.
 */
export function spawnGate(g: SpawnGate, dt: number, alive: number, cap: number, every: () => number): boolean {
  g.wait -= dt;
  if (g.wait > 0 || alive >= cap) return false;
  g.wait = every();
  return true;
}

/** A wave's runners: bent forward, arms out, at this pace (m/s) and with this much health. */
export const RUNNER = { speed: 4.2, hp: 160 } as const;
const runners = new WeakMap<EnemyDef, EnemyDef>();

/**
 * Whether a mob's bite or clutch draws its sweep in the air (CombatFx.arc). One of a horde does not: the lunge and the
 * bite are in its body, and two dozen at once laid a field of green crescents over the road (the fifth look,
 * 2026-12-27, "copy exactly how it is on the reels": the reels show bodies and fire, nothing else).
 */
export function swooshes(def: Pick<EnemyDef, 'horde'>): boolean {
  return !def.horde;
}

/** The runner of `def`'s kind: a copy of its def, faster and frailer (one copy a kind; a runner's own def is itself). */
export function runnerOf(def: EnemyDef): EnemyDef {
  if (def.runner) return def;
  let r = runners.get(def);
  if (!r) { r = { ...def, brain: { ...def.brain }, speed: RUNNER.speed, maxHp: RUNNER.hp, runner: true }; runners.set(def, r); }
  return r;
}
