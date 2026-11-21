/**
 * The Antlered Warden's grove (round 2 of the co-op playtest, 2026-11-21): which way a tree bursting up under the hero
 * throws them. Off the trunk, away from its middle; right over the middle, away from the Warden (straight up would
 * land them on the tree's top).
 */
export function groveToss(hero: { x: number; z: number }, tree: { x: number; z: number }, warden: { x: number; z: number }): [number, number] {
  let dx = hero.x - tree.x, dz = hero.z - tree.z;
  if (Math.hypot(dx, dz) < 0.3) { dx = hero.x - warden.x; dz = hero.z - warden.z; }
  const l = Math.hypot(dx, dz);
  return l > 1e-6 ? [dx / l, dz / l] : [1, 0];
}

/** How thick a grove tree's trunk stands, once it is solid. */
export const GROVE_TRUNK = 0.5;

/** No living body (the hero, a companion) within a trunk and a body's width of the tree: it may turn solid. */
export function groveClear(tree: { x: number; z: number }, hero: { x: number; z: number }, allies: ReadonlyArray<{ pos: { x: number; z: number }; hp: number }>): boolean {
  const near = (p: { x: number; z: number }) => Math.hypot(p.x - tree.x, p.z - tree.z) < GROVE_TRUNK + 0.6;
  return !near(hero) && !allies.some((a) => a.hp > 0 && near(a.pos));
}
