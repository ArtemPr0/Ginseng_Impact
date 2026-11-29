import type { Material, Mesh, MeshStandardMaterial, Object3D } from 'three';

/**
 * Bodies between the camera and the hero fade to see-through (the playtest of 2026-11-28: "the camera is walking
 * through an NPC ... it blocks the view"). The camera's spring arm keeps out of walls and roofs (CameraWorld); people
 * and mobs have no colliders for it, so instead of pushing the camera in, whoever stands in the way turns ghostly.
 */

type P = { x: number; y: number; z: number };

/** How far along the camera → hero line a body must stand to count (not right at the hero: a foe in their face). */
const NEAR_HERO = 0.92;
/** How far under the focus (the hero's head) the hero still shows: down to the hips (m). */
const HERO_DOWN = 0.8;

/**
 * Whether a standing body (a vertical capsule: feet at `c`, radius `r`, height `h`) crosses the line from the camera
 * `a` to the hero's focus `b` (their head), or the lines down to their hips, between them.
 */
export function blocksView(a: P, b: P, c: P, r: number, h: number): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-6) return false;
  // Closest point of the line to the body's axis, in plan (the axis is vertical).
  const t = ((c.x - a.x) * dx + (c.z - a.z) * dz) / len2;
  if (t <= 0 || t >= NEAR_HERO) return false;
  const px = a.x + dx * t - c.x, pz = a.z + dz * t - c.z;
  if (px * px + pz * pz > r * r) return false;
  // The sight lines to the hero's head (the focus) and down to their hips, there: hidden if they cross the body.
  const top = a.y + dy * t, low = a.y + (dy - HERO_DOWN) * t;
  return top >= c.y - 0.1 && low <= c.y + h + 0.1;
}

export interface Occluder { object: Object3D; x: number; y: number; z: number; r: number; h: number }

/** Opacity a blocking body fades to, and how fast it fades (per second). */
const GHOST = 0.22;
const RATE = 6;

interface Faded { k: number; swaps: Array<{ mesh: Mesh; orig: Material | Material[]; copy: Material | Material[] }> | null }

export class Occluders {
  private readonly faded = new Map<Object3D, Faded>();

  update(cam: P, focus: P, bodies: Iterable<Occluder>, dt: number): void {
    const blocking = new Set<Object3D>();
    for (const b of bodies) if (b.object.visible && blocksView(cam, focus, b, b.r, b.h)) blocking.add(b.object);
    for (const o of blocking) if (!this.faded.has(o)) this.faded.set(o, { k: 1, swaps: null });
    for (const [o, f] of this.faded) {
      const target = blocking.has(o) ? GHOST : 1;
      const step = RATE * dt;
      f.k = f.k < target ? Math.min(target, f.k + step) : Math.max(target, f.k - step);
      if (f.k >= 1) { this.restore(f); this.faded.delete(o); continue; }
      if (!f.swaps) f.swaps = this.swap(o);
      for (const s of f.swaps) {
        const copies = Array.isArray(s.copy) ? s.copy : [s.copy], origs = Array.isArray(s.orig) ? s.orig : [s.orig];
        copies.forEach((m, i) => {
          m.opacity = f.k * ((m.userData.baseOpacity as number | undefined) ?? 1);
          // The original's live colours (a mob's hit flash writes its own materials, not these copies).
          const o = origs[i] as Partial<MeshStandardMaterial> | undefined, c = m as Partial<MeshStandardMaterial>;
          if (o?.emissive && c.emissive) { c.emissive.copy(o.emissive); c.emissiveIntensity = o.emissiveIntensity; }
          if (o?.color && c.color) c.color.copy(o.color);
        });
      }
    }
  }

  /** Every mesh of `o` onto see-through copies of its materials (the shared originals are left alone). */
  private swap(o: Object3D): NonNullable<Faded['swaps']> {
    const out: NonNullable<Faded['swaps']> = [];
    const copyOf = (m: Material): Material => {
      const c = m.clone();
      // (clone() drops shader patches: the green eyes, trippy mobs, gaits, dissolves. Review 2026-11-29.)
      c.onBeforeCompile = m.onBeforeCompile;
      c.customProgramCacheKey = m.customProgramCacheKey;
      c.userData.baseOpacity = m.transparent ? m.opacity : 1;
      c.transparent = true;
      c.depthWrite = false;
      return c;
    };
    o.traverse((n) => {
      const mesh = n as Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const orig = mesh.material;
      const copy = Array.isArray(orig) ? orig.map(copyOf) : copyOf(orig);
      mesh.material = copy;
      out.push({ mesh, orig, copy });
    });
    return out;
  }

  private restore(f: Faded): void {
    if (!f.swaps) return;
    for (const s of f.swaps) {
      if (s.mesh.material === s.copy) s.mesh.material = s.orig;
      for (const m of Array.isArray(s.copy) ? s.copy : [s.copy]) m.dispose();
    }
    f.swaps = null;
  }
}
