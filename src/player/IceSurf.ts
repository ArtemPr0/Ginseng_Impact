import { HEAD } from './CharacterController';
/**
 * Wren's Ice Surf (pcNastyx's "the most unique element", DfwNbybgw7w): a ribbon of pale, cracked ice grows under his
 * feet and he rides it, fast, curving up into the air and down again; behind him it stands as a bridge, then melts.
 *
 * Cast from the bar (Alt+3). He is carried along `dir` at SURF.speed whatever the keys do; the stick turns the ribbon
 * a curve at a time, Space climbs, C dives, X lets go. Pure: the caller adds and removes the colliders (onAdd,
 * onRemove; marked `walk`, so the ground the ribbon is measured from never counts its own ice), moves him along
 * (dirX, dirZ) and pins him to `level` while `riding`, and draws the ribbon from `segs` (IceRibbon).
 */
export const SURF = {
  /** Seconds one ride lasts. */
  time: 6,
  /** How fast it carries him (m/s): past his sprint, a surf. */
  speed: 13,
  /** Space climbs, C dives (m/s). */
  climb: 6,
  sink: 8,
  /** The highest it climbs over the ground (m). */
  height: 16,
  /** How fast the stick turns it (rad/s). */
  turn: 2.6,
  /** A piece of ribbon every this many metres; each one's collider radius, and how deep it is under his feet. */
  spacing: 0.5,
  r: 0.75,
  depth: 0.45,
  /** Seconds a piece stands, then melts over `fade`. */
  life: 7,
  fade: 0.8,
  /** The ribbon's width as drawn (m). */
  width: 1.5,
} as const;

export interface SurfKeys {
  up: boolean; down: boolean; letGo: boolean;
  /** Where the stick points on the ground (camera-turned), or null to run straight on. */
  steer: { x: number; z: number } | null;
}

export interface IceSeg {
  x: number; z: number; top: number;
  /** The ribbon's way through it (unit), for its two edges. */
  dx: number; dz: number;
  /** Which ride laid it; seconds since. */
  ride: number; t: number;
  collider: { kind: 'cyl'; x: number; z: number; r: number; top: number; bottom?: number; walk: true };
}

export class IceSurf {
  readonly segs: IceSeg[] = [];
  onAdd?: (c: IceSeg['collider']) => void;
  onRemove?: (c: IceSeg['collider']) => void;
  riding = false;
  /** The height he rides at (world y). */
  level = 0;
  dirX = 1;
  dirZ = 0;
  private left = 0;
  private rideId = 0;
  private last: { x: number; z: number } | null = null;

  start(me: { x: number; y: number; z: number }, yaw: number, groundAt: (x: number, z: number) => number): void {
    this.riding = true;
    this.rideId++;
    this.left = SURF.time;
    this.level = Math.max(me.y, groundAt(me.x, me.z));
    this.dirX = Math.cos(yaw); this.dirZ = Math.sin(yaw);
    this.last = null;
    this.lay(me.x, me.z);
  }

  /** Off it now (X, time up, a switch of hero): its ice stays to melt in its own time. */
  stop(): void { this.riding = false; this.last = null; }

  update(dt: number, k: SurfKeys, me: { x: number; y: number; z: number }, groundAt: (x: number, z: number) => number, roofAt?: (x: number, z: number) => number): void {
    if (this.riding) {
      this.left -= dt;
      if (k.letGo || this.left <= 0) this.stop();
      else {
        if (k.steer && Math.hypot(k.steer.x, k.steer.z) > 0.01) {
          // A curve, not a snap: at most SURF.turn rad/s toward the stick.
          const want = Math.atan2(k.steer.z, k.steer.x), have = Math.atan2(this.dirZ, this.dirX);
          let d = want - have;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          const a = have + Math.max(-SURF.turn * dt, Math.min(SURF.turn * dt, d));
          this.dirX = Math.cos(a); this.dirZ = Math.sin(a);
        }
        this.level += (k.up ? SURF.climb : 0) * dt - (k.down ? SURF.sink : 0) * dt;
        const g = groundAt(me.x, me.z);
        this.level = Math.min(Math.max(this.level, g), g + SURF.height);
        if (roofAt) this.level = Math.max(g, Math.min(this.level, roofAt(me.x, me.z) - HEAD));
        this.grow(me);
      }
    }
    this.age(dt);
  }

  /**
   * Another player's ride as their poses show it (their GEAR.SURF bit): the ribbon laid under where they are, heading
   * the way they go. Drawn only: it never asks for colliders (nothing here stands on it).
   */
  trace(dt: number, me: { x: number; y: number; z: number }, riding: boolean): void {
    this.remote = true;
    if (riding && !this.riding) { this.riding = true; this.rideId++; this.last = null; }
    else if (!riding && this.riding) this.stop();
    if (this.riding) {
      const last = this.last;
      if (last) { const dx = me.x - last.x, dz = me.z - last.z, d = Math.hypot(dx, dz); if (d > 1e-3) { this.dirX = dx / d; this.dirZ = dz / d; } }
      this.level = me.y;
      this.grow(me);
    }
    this.age(dt);
  }

  private remote = false;

  /** Every piece a step older; gone (collider and all) once melted. */
  private age(dt: number): void {
    for (let i = this.segs.length - 1; i >= 0; i--) {
      const s = this.segs[i];
      if ((s.t += dt) >= SURF.life + SURF.fade) { this.segs.splice(i, 1); if (!this.remote) this.onRemove?.(s.collider); }
    }
  }

  /** How much of a piece stands (1, melting to 0 over SURF.fade). */
  scale(s: IceSeg): number { return s.t <= SURF.life ? 1 : Math.max(0, 1 - (s.t - SURF.life) / SURF.fade); }

  /** Takes it all away at once (he left the area). */
  clear(): void {
    if (!this.remote) for (const s of this.segs) this.onRemove?.(s.collider);
    this.segs.length = 0;
    this.stop();
  }

  /** The pieces his move since the last one calls for, every SURF.spacing metres along the way. */
  private grow(me: { x: number; z: number }): void {
    const last = this.last;
    if (!last) { this.lay(me.x, me.z); return; }
    const dx = me.x - last.x, dz = me.z - last.z, d = Math.hypot(dx, dz);
    for (let i = 1; i <= Math.floor(d / SURF.spacing); i++) this.lay(last.x + (dx / d) * SURF.spacing * i, last.z + (dz / d) * SURF.spacing * i);
  }

  private lay(x: number, z: number): void {
    const top = this.level;
    const collider: IceSeg['collider'] = { kind: 'cyl', x, z, r: SURF.r, top, bottom: top - SURF.depth, walk: true };
    const s: IceSeg = { x, z, top, dx: this.dirX, dz: this.dirZ, ride: this.rideId, t: 0, collider };
    this.segs.push(s);
    this.last = { x, z };
    if (!this.remote) this.onAdd?.(collider);
  }
}
