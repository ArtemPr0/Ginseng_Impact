/**
 * The moon-shell snail's body as a collider (playtest 2026-11-18, third round: blocks of a Stone Wall thrown at it hung
 * in the air): its own baked height grid (colliderGrids 'colossus'), not a box over its dome, moved with it as it
 * crawls. Off its shell and head nothing stands.
 */
import { gridFootprint, type GridFootprint } from './Colliders';

export function snailSolid(): GridFootprint | null {
  return gridFootprint('colossus', 0, 0, 0, 0);
}

/** Puts the snail's collider where its root is (feet at y, turned by its root's rotation.y). */
export function placeSnail(f: GridFootprint, x: number, y: number, z: number, rotY: number): void {
  f.top += y - f.base;
  f.x = x; f.z = z; f.base = y; f.rotY = rotY;
}
