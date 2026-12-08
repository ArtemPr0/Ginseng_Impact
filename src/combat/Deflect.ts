import { Vector3 } from 'three';

/** A shot as the whirlwind sees it (CombatSystem's Projectile). */
export interface Turnable { pos: Vector3; vel: Vector3; owner: 'player' | 'enemy'; hit: Set<number> }

const _out = new Vector3();

/**
 * Wren's whirlwind (DfqmKWQt6sl, 36 s: the spin that deflects the fireballs): every enemy shot within `r` of `at` is
 * thrown back out of the wind (away from him, at its own speed, never down into him) and becomes his. Returns how many.
 */
export function turnBack(shots: Iterable<Turnable>, at: { x: number; y: number; z: number }, r: number): number {
  let n = 0;
  for (const p of shots) {
    if (p.owner !== 'enemy') continue;
    _out.set(p.pos.x - at.x, p.pos.y - at.y, p.pos.z - at.z);
    if (_out.length() > r) continue;
    const speed = p.vel.length();
    // Out of the wind the way it came (back along its own line), lifted off him.
    _out.copy(p.vel).multiplyScalar(-1);
    if (_out.y < 0.15 * speed) _out.y = 0.15 * speed;
    if (_out.lengthSq() < 1e-9) _out.set(p.pos.x - at.x, 1, p.pos.z - at.z);
    p.vel.copy(_out.normalize().multiplyScalar(Math.max(speed, 6)));
    p.owner = 'player';
    p.hit.clear();
    n++;
  }
  return n;
}
