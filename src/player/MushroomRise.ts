/**
 * Wren's mushroom rise (playtest 2026-11-17, after the reel's ice ramp; reworked 2026-11-18: "a lot of small mushrooms
 * so he goes up smoothly, varied sizes, hold for longer, faster than running"): hold Space and small mushrooms of
 * mixed sizes sprout under her every RISE.every seconds, each lifting her RISE.step higher, with smaller ones round
 * the stack, up to RISE.height over the ground. Each is solid (a cylinder collider) and stands for RISE.life seconds,
 * then sinks away. While she rises she runs RISE.run times her pace. Letting go stops the growing; she can jump off.
 * Pure: the caller adds and removes the colliders (onAdd, onRemove) and draws the mushrooms.
 */
export const RISE = {
  /** Metres each new mushroom lifts her over the last (small steps: a smooth climb). */
  step: 0.42,
  /** Seconds between mushrooms while Space is held (step / every: about 5 m/s up). */
  every: 0.08,
  /** The highest she rises over the real ground (m). */
  height: 20,
  life: 8,
  /** Seconds a mushroom takes to push her its step higher (and to grow, drawn), and to sink at the end. */
  grow: 0.12,
  sink: 0.5,
  /** Space held this long before the first one (a tap is her jump). */
  hold: 0.2,
  /** Cap radii (m) of the one under her feet, and of the little ones round the stack. */
  r: [0.42, 0.8] as const,
  filler: [0.22, 0.45] as const,
  /** Her run speed while rising, times her pace (faster than her sprint). */
  run: 2.4,
};

export interface Shroom {
  x: number; z: number;
  /** The ground under it, and how high its cap stands at full height. */
  ground: number; height: number;
  t: number;
  /** One she stands on (her lift), or a little one round the stack (drawn, solid, never lifts her past the top). */
  main: boolean;
  collider: { kind: 'cyl'; x: number; z: number; r: number; top: number };
}

export class MushroomRise {
  readonly shrooms: Shroom[] = [];
  onAdd?: (f: Shroom['collider']) => void;
  onRemove?: (f: Shroom['collider']) => void;
  /** She is rising now (Space held and the mushrooms still coming): the caller speeds her run. */
  rising = false;
  private held = 0;
  private since = 0;
  /** The top of the last mushroom this hold. */
  private last = -Infinity;
  private seed = 12345;

  private rand(a: number, b: number): number {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return a + (b - a) * (this.seed / 0x7fffffff);
  }

  /** One step: `held` Space is down (and she may rise: Wren, on her feet or on her mushrooms). */
  update(dt: number, held: boolean, me: { x: number; y: number; z: number }, groundAt: (x: number, z: number) => number): void {
    this.rising = false;
    if (held) {
      if (this.held === 0) { this.last = -Infinity; this.since = RISE.every; }
      this.held += dt;
      this.since += dt;
      const ground = groundAt(me.x, me.z);
      const cap = ground + RISE.height;
      if (this.held >= RISE.hold && me.y < cap - 0.05) {
        this.rising = true;
        if (this.since >= RISE.every) {
          this.since = 0;
          const top = Math.min(cap, Math.max(me.y, this.last) + RISE.step);
          this.last = top;
          this.sprout(me.x, me.z, ground, top - ground, this.rand(RISE.r[0], RISE.r[1]), true);
          // Little ones round the stack, lower down: the cluster the reel's ramp grows from.
          if (this.rand(0, 1) < 0.6) {
            const a = this.rand(0, Math.PI * 2), d = this.rand(0.6, 1.1);
            const x = me.x + Math.cos(a) * d, z = me.z + Math.sin(a) * d;
            const g = groundAt(x, z);
            this.sprout(x, z, g, Math.max(0.3, (top - g) * this.rand(0.25, 0.8)), this.rand(RISE.filler[0], RISE.filler[1]), false);
          }
        }
      }
    } else this.held = 0;
    for (let i = this.shrooms.length - 1; i >= 0; i--) {
      const s = this.shrooms[i];
      s.t += dt;
      if (s.t >= RISE.life + RISE.sink) {
        this.shrooms.splice(i, 1);
        this.onRemove?.(s.collider);
        continue;
      }
      s.collider.top = this.top(s);
    }
  }

  private sprout(x: number, z: number, ground: number, height: number, r: number, main: boolean): void {
    const collider = { kind: 'cyl' as const, x, z, r, top: ground };
    const s: Shroom = { x, z, ground, height, t: 0, main, collider };
    collider.top = this.top(s);
    this.shrooms.push(s);
    this.onAdd?.(collider);
  }

  /** Its solid top now: growing, it pushes up its last step in a straight line (a smooth lift), then stands, then sinks. */
  private top(s: Shroom): number {
    const full = s.ground + s.height;
    if (s.t < RISE.grow) return full - Math.min(s.height, RISE.step) * (1 - s.t / RISE.grow);
    return s.ground + s.height * this.scale(s);
  }

  /** How grown a mushroom is now (0 to 1), as drawn: growing, standing, sinking. */
  scale(s: Shroom): number {
    if (s.t < RISE.grow) { const k = s.t / RISE.grow; return 1 - (1 - k) * (1 - k); }
    if (s.t > RISE.life) return Math.max(0, 1 - (s.t - RISE.life) / RISE.sink);
    return 1;
  }

  /** Takes every mushroom away at once (she switched hero, left the area). */
  clear(): void {
    for (const s of this.shrooms) this.onRemove?.(s.collider);
    this.shrooms.length = 0;
    this.held = 0;
    this.rising = false;
  }
}

/**
 * How to draw a mushroom model over a Shroom: its box (`minY`, the foot below the model's origin, and its size) is
 * scaled to the collider's width (2.3 radii across) and to the grown height (`k` 0..1 of `sh.height`), and lifted so its
 * foot stands on the ground and its top is where she stands (a centred model would sink half into the ground).
 */
export function shroomFit(box: { minY: number; size: { x: number; y: number; z: number } }, sh: { ground: number; height: number; collider: { r: number } }, k: number): { sx: number; sy: number; y: number } {
  const wide = (sh.collider.r * 2.3) / Math.max(0.01, box.size.x, box.size.z);
  const sx = wide * (0.6 + 0.4 * k);
  const sy = (sh.height * k) / Math.max(0.01, box.size.y);
  return { sx, sy, y: sh.ground - box.minY * sy };
}
