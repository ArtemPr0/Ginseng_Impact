/**
 * The pillared vault (galaxy-hall.glb, Dd0wR9Jh2lH) from the inside, and the marble throne that stands in it: what there
 * is to stand on and to bump into, by their meshes. Both throne rooms (the island castle's, Yung Lune's) are built in it.
 *
 * They had hand-made floors: a box 0.27 m under the floor one sees, so heroes, bones and loot stood ankle-deep in it; no
 * rock banks, so one walked into them and the crown fell inside one; a throne step 0.25 m under its stone and half a
 * metre longer than it (the playtest of 2026-12-26: "the crown and loot is also kind of stuck inside the floor mesh").
 */
import { gridFootprint, HeightWorld, type Footprint } from './Colliders';

/** galaxy-hall.glb at 15 m, measured from its mesh. */
export const HALL = {
  /** Its floor down the aisle over where the model is placed (m): 0.19-0.33. */
  floor: 0.27,
  /** Half its side (m): 27 × 27. */
  half: 13.6,
  /** Where its vault starts (m). */
  vault: 11,
} as const;

/**
 * The hall placed at (x, y, z): its floor and its rock by the mesh (the baked `galaxy-hall:inside`,
 * scripts/collider-grids.mjs: what stands under the roof, the vault left out), four walls and the vault overhead.
 */
export function hallShell(x: number, y: number, z: number): Footprint[] {
  const h = HALL.half;
  const out: Footprint[] = [
    // (Under the mesh's own floor, for a cell where it has a hole.)
    { kind: 'box', x, z, hw: h, hd: h, top: y },
    { kind: 'box', x: x - h - 0.3, z, hw: 0.4, hd: h + 0.6, top: y + 80 }, { kind: 'box', x: x + h + 0.3, z, hw: 0.4, hd: h + 0.6, top: y + 80 },
    { kind: 'box', x, z: z - h - 0.3, hw: h + 0.6, hd: 0.4, top: y + 80 }, { kind: 'box', x, z: z + h + 0.3, hw: h + 0.6, hd: 0.4, top: y + 80 },
    { kind: 'box', x, z, hw: h + 0.6, hd: h + 0.6, top: y + 80, bottom: y + HALL.vault },
  ];
  const inside = gridFootprint('galaxy-hall:inside', x, y, z);
  if (inside) out.push(inside);
  return out;
}

/**
 * The hall's roof, for HeightWorld.addCeiling (x0, z0, x1, z1, y): its pillars and walls run up into the vault, so there
 * is nothing on top of them to climb onto. Without it a hero climbed a pillar to its top and stood on the box that is
 * the vault, 80 m up and outside the hall (played 2026-12-26).
 */
export function hallRoof(x: number, y: number, z: number): [number, number, number, number, number] {
  const h = HALL.half + 1;
  return [x - h, z - h, x + h, z + h, y + HALL.vault];
}

/** The floor one sees in a hall placed at (x, y, z), at any (px, pz) in it: where something set down there by hand should stand. */
export function hallFloor(x: number, y: number, z: number): (px: number, pz: number) => number {
  const w = new HeightWorld({ heightAt: () => y });
  w.add(...hallShell(x, y, z));
  return (px, pz) => w.heightAt(px, pz, y + 1);
}

/** The same at one spot. */
export function hallFloorAt(x: number, y: number, z: number, px: number, pz: number): number {
  return hallFloor(x, y, z)(px, pz);
}

/** marble-throne.glb at its registry height, measured from its mesh over its base (m; z forward of its middle). */
export const THRONE = {
  /** The stone step it stands on. */
  step: { top: 0.25, hw: 1.21, hd: 1.3 },
  /** Its seat between the arms: the top, and how far its front edge is ahead of the throne's middle. */
  seat: { top: 0.67, front: 0.41 },
  /** Its body (arms, seat and back): half its width, and from its back to the seat's front. */
  body: { hw: 1.05, back: -0.95 },
} as const;

/** The throne standing with its base at (x, base, z), facing +z: its step, and its body up to the seat. */
export function throneSolid(x: number, base: number, z: number): Footprint[] {
  const b = THRONE.body, s = THRONE.seat;
  return [
    { kind: 'box', x, z, hw: THRONE.step.hw, hd: THRONE.step.hd, top: base + THRONE.step.top },
    { kind: 'box', x, z: z + (b.back + s.front) / 2, hw: b.hw, hd: (s.front - b.back) / 2, top: base + s.top },
  ];
}
