import type { Footprint } from '../world/Colliders';

/** What SolidBodies needs of an enemy: where it is, whether it lives, and its def's `solid` (EnemyDef.solid). */
export interface SolidBody {
  pos: { x: number; y: number; z: number };
  alive: boolean;
  def: { solid?: { r: number; top: number } };
}

/**
 * Enemies you can stand on (EnemyDef.solid: the Frog God). Each gets a moving cylinder in the height world (radius `r`,
 * its top `top` metres over the body's feet) that follows it every step. `before` hides it while the body itself
 * steps, so it never climbs onto its own back; `after` puts it back where the body now is (or hides it for good once
 * it dies).
 */
export class SolidBodies {
  private readonly shapes = new Map<SolidBody, Footprint & { kind: 'cyl' }>();

  constructor(private readonly moving: Footprint[]) {}

  before(e: SolidBody): void {
    const f = this.shapes.get(e);
    if (f) f.top = -Infinity;
  }

  after(e: SolidBody): void {
    const solid = e.def.solid;
    if (!solid) return;
    let f = this.shapes.get(e);
    if (!f) {
      f = { kind: 'cyl', x: e.pos.x, z: e.pos.z, r: solid.r, top: -Infinity };
      this.shapes.set(e, f);
      this.moving.push(f);
    }
    f.x = e.pos.x;
    f.z = e.pos.z;
    f.top = e.alive ? e.pos.y + solid.top : -Infinity;
  }

  /** Runs `fn` with every body out of the height world (shots: a body's own orbs start inside it), then puts them back. */
  aside(fn: () => void): void {
    const tops: number[] = [];
    for (const f of this.shapes.values()) { tops.push(f.top); f.top = -Infinity; }
    try { fn(); } finally { let i = 0; for (const f of this.shapes.values()) f.top = tops[i++]; }
  }
}

/** The hero's own half-width against a body. */
export const HERO_R = 0.4;

/** A body the hero cannot walk through: its centre, radius, and (optional) height for walking over or under it. */
export interface PushBody {
  pos: { x: number; y: number; z: number };
  r: number;
  alive: boolean;
  height?: number;
  flying?: boolean;
}

/** The turns tried, in order, when the straight way out of a body is blocked: the nearest sides first. */
const DETOURS = [0, 1, -1, 2, -2, 3, -3, 4].map((k) => (k * Math.PI) / 4);

/**
 * Puts a hero who has walked into a body back at its edge (the full pass of 2026-11-15: the hero walked through the
 * Hollow King, 6 m across, and off the cliff behind him): straight out from its centre, or, when that spot is in a wall
 * or over a drop (`blocked`), round to the nearest open side; boxed in on every side, the hero stays put. The part of
 * `vel` that runs into the body is taken away. Bodies that are dead, flying, or not at the hero's height (from 1 m under
 * their feet to their top) are passed by.
 */
export function pushOut(p: { x: number; y: number; z: number }, bodies: Iterable<PushBody>, blocked: (x: number, z: number) => boolean, vel?: { x: number; z: number }): void {
  for (const b of bodies) {
    if (!b.alive || b.flying) continue;
    if (p.y < b.pos.y - 1 || p.y > b.pos.y + (b.height ?? 2)) continue;
    const dx = p.x - b.pos.x, dz = p.z - b.pos.z;
    const reach = b.r + HERO_R;
    const d = Math.hypot(dx, dz);
    if (d >= reach) continue;
    const base = d > 1e-4 ? Math.atan2(dz, dx) : 0;
    for (const turn of DETOURS) {
      const ux = Math.cos(base + turn), uz = Math.sin(base + turn);
      const nx = b.pos.x + ux * reach, nz = b.pos.z + uz * reach;
      if (blocked(nx, nz)) continue;
      p.x = nx;
      p.z = nz;
      if (vel) {
        const into = vel.x * ux + vel.z * uz;
        if (into < 0) { vel.x -= into * ux; vel.z -= into * uz; }
      }
      break;
    }
  }
}

/**
 * One of the folk as the hero meets him on foot (the playtest of 2026-12-26, the Sunken City: "we are running through
 * an NPC ... running near him but not physically going through him"; only mobs stood their ground): a body a person
 * wide for his `height` (0.26 m for 1.8 m, a gnome's a hand, an ogre's no wider than leaves room in a doorway), or
 * null for one that is not there (out of the world, or with no body of its own: the vale's dragon speaks for a
 * landmark). He is where he is drawn (`object.position`: a step back from a swing, or run from a falling house, he was
 * air there and an unseen post at home). `into`: a body to fill, kept by the caller from frame to frame.
 */
export function npcBody(n: { object: { position: { x: number; y: number; z: number } }; hidden: boolean; def: { invisible?: boolean } }, height: number, into?: PushBody): PushBody | null {
  if (n.hidden || n.def.invisible) return null;
  const b = into ?? { pos: n.object.position, r: 0, alive: true };
  b.pos = n.object.position;
  b.r = Math.min(0.4, Math.max(0.06, height / 7));
  b.alive = true;
  b.height = height;
  b.flying = false;
  return b;
}

/** How near before him a walking townsman lets nobody be (m): his body and the hero's (0.4 + 0.4 at most) and a hand. */
const WAY = 0.95;

/**
 * Whether the hero at (px, pz) stands in the way of one of the folk at (nx, nz) walking along (ux, uz) (a unit heading):
 * within a step of him and before him, a third of a turn to either side. He waits then (world/NPCs): his body is solid
 * (npcBody), and walking on he shoved a hero who stood in a talk or a cast along ahead of him.
 */
export function inTheWay(nx: number, nz: number, ux: number, uz: number, px: number, pz: number): boolean {
  const dx = px - nx, dz = pz - nz, d = Math.hypot(dx, dz);
  if (d > WAY) return false;
  return d < 1e-4 || (dx * ux + dz * uz) / d > 0.5;
}

/**
 * A mob the hero cannot walk through on foot: alive, on its own feet (not held or in the air from a throw: the one in
 * Sir Aldric's hand shoved him across the plaza), not a flyer, a drifting critter or a standable body.
 */
export function blocksHero(e: { alive: boolean; held: boolean; thrown: unknown; def: { flying?: boolean; passive?: boolean; solid?: unknown } }): boolean {
  return e.alive && !e.held && !e.thrown && !e.def.flying && !e.def.passive && !e.def.solid;
}
