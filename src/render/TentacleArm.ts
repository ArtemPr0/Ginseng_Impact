import { Bone, BufferGeometry, Float32BufferAttribute, Group, Matrix4, Quaternion, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, type Material, type Mesh, type Object3D } from 'three';
import type { Chain } from '../combat/Fabrik';
import { keepOnDispose } from './dispose';

/**
 * A long Meshy mesh (Big Gerald's tentacle, the Antlered Warden's whip branch; round 2 of the co-op playtest,
 * 2026-11-21) skinned in code to a chain of bones and posed from a FABRIK chain (combat/Fabrik.ts).
 */

/** Which axis a mesh is long along (0 x, 1 y, 2 z), which way it runs from its thick end (1: toward +), and how long. */
/** (`thick`: how far off its long axis its skin is at the thick end, the mean over that end's sixth.) */
export function alongAxis(g: BufferGeometry): { axis: 0 | 1 | 2; sign: 1 | -1; length: number; center: [number, number, number]; thick: number } {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const ext = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z];
  const axis = (ext[0] >= ext[1] && ext[0] >= ext[2] ? 0 : ext[1] >= ext[2] ? 1 : 2) as 0 | 1 | 2;
  const lo = [b.min.x, b.min.y, b.min.z][axis], len = ext[axis];
  const center: [number, number, number] = [(b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2];
  const pos = g.getAttribute('position');
  // (How wide each end is: the mean distance off the long axis of the vertices in its last sixth.)
  let rLo = 0, nLo = 0, rHi = 0, nHi = 0;
  const o = [0, 1, 2].filter((k) => k !== axis);
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const t = len > 0 ? (p[axis] - lo) / len : 0.5;
    const r = Math.hypot(p[o[0]] - center[o[0]], p[o[1]] - center[o[1]]);
    if (t < 1 / 6) { rLo += r; nLo++; } else if (t > 5 / 6) { rHi += r; nHi++; }
  }
  const lo6 = nLo ? rLo / nLo : 0, hi6 = nHi ? rHi / nHi : 0;
  const sign = lo6 >= hi6 ? 1 : -1;
  return { axis, sign, length: len, center, thick: Math.max(lo6, hi6) };
}

/** `source` stood up: a copy with its thick end at the origin, running up +y (its own size). */
export function upright(source: BufferGeometry): BufferGeometry {
  const g = source.clone();
  const a = alongAxis(g);
  g.translate(-a.center[0], -a.center[1], -a.center[2]);
  const dir = new Vector3().setComponent(a.axis, a.sign);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(dir, UP));
  g.translate(0, a.length / 2, 0);
  return g;
}

/**
 * Which side of a stood-up arm its suckers are on (radians round +y, from +x toward +z): where its vertices crowd off
 * the axis (a sucker is many small faces, the back of the arm a few large ones). Null for a mesh with no such side.
 */
export function suckerSide(up: BufferGeometry): number | null {
  const pos = up.getAttribute('position');
  let sx = 0, sz = 0, sr = 0;
  for (let i = 0; i < pos.count; i++) { sx += pos.getX(i); sz += pos.getZ(i); sr += Math.hypot(pos.getX(i), pos.getZ(i)); }
  if (!pos.count || Math.hypot(sx, sz) < sr * 0.1) return null;
  return Math.atan2(sz, sx);
}

const UP = new Vector3(0, 1, 0);
const _d = new Vector3();
const _prev = new Vector3();
const _q = new Quaternion();
const _dq = new Quaternion();

export class TentacleArm {
  readonly object = new Group();
  readonly mesh: SkinnedMesh;
  private readonly bones: Bone[] = [];

  /** `n` bones, the mesh stretched to `length` from its thick end (at the arm's origin) up its +y. */
  /** `girth` scales the arm across (1: the mesh's own proportions at `length`); `roll` turns it round its length. */
  constructor(source: BufferGeometry, material: Material | Material[], n: number, length: number, girth = 1, roll = 0) {
    const a = alongAxis(source);
    // Thick end to the origin, running up +y, `length` long.
    const g = upright(source);
    if (roll) g.rotateY(roll);
    const k = a.length > 1e-6 ? length / a.length : 1;
    g.scale(k * girth, k, k * girth);
    const seg = length / n;
    const pos = g.getAttribute('position');
    const idx: number[] = [], wt: number[] = [];
    // Each vertex on the bones round it, falling off over a bone and a half (smooth bends; with two hard-edged bones a
    // tight coil pinched at every joint: the playtest of 2026-11-28).
    for (let i = 0; i < pos.count; i++) {
      const s = Math.max(0, Math.min(n, pos.getY(i) / seg));
      const near: Array<[number, number]> = [];
      for (let j = Math.max(0, Math.floor(s) - 1); j <= Math.min(n, Math.floor(s) + 2); j++) {
        const w = Math.max(0, 1 - Math.abs(s - j) / 1.5) ** 2;
        if (w > 0) near.push([j, w]);
      }
      near.sort((p, q) => q[1] - p[1]);
      const top = near.slice(0, 4);
      const sum = top.reduce((a, q) => a + q[1], 0) || 1;
      for (let k = 0; k < 4; k++) { idx.push(top[k]?.[0] ?? 0); wt.push((top[k]?.[1] ?? 0) / sum); }
    }
    g.setAttribute('skinIndex', new Uint16BufferAttribute(idx, 4));
    g.setAttribute('skinWeight', new Float32BufferAttribute(wt, 4));
    const inverses: Matrix4[] = [];
    for (let i = 0; i <= n; i++) {
      const bone = new Bone();
      bone.position.set(0, i * seg, 0);
      this.bones.push(bone);
      this.object.add(bone);
      inverses.push(new Matrix4().makeTranslation(0, -i * seg, 0));
    }
    this.mesh = new SkinnedMesh(g, material);
    // (It moves far past its bind bounds.)
    this.mesh.frustumCulled = false;
    // (Its geometry is this arm's own copy, its material the Meshy file's: see disposeObject.)
    this.mesh.userData.ownGeometry = true;
    keepOnDispose(material);
    this.object.add(this.mesh);
    this.object.updateMatrixWorld(true);
    this.mesh.bind(new Skeleton(this.bones, inverses));
  }

  /** Lays the bones along chain `c` (in this arm's parent's space, as the arm's object sits at its origin). */
  pose(c: Chain): void {
    const n = this.bones.length - 1;
    // Each bone turned from the one before by just its bend (parallel transport): wound into a coil the skin twists
    // along it smoothly instead of flipping where a bone's shortest turn from straight up jumps (2026-11-28).
    _prev.copy(UP);
    _q.identity();
    for (let i = 0; i <= n; i++) {
      const j = Math.min(i, n - 1);
      _d.set(c.x[j + 1] - c.x[j], c.y[j + 1] - c.y[j], c.z[j + 1] - c.z[j]);
      const l = _d.length();
      const b = this.bones[i];
      b.position.set(c.x[i], c.y[i], c.z[i]);
      if (l > 1e-6) {
        _d.multiplyScalar(1 / l);
        _dq.setFromUnitVectors(_prev, _d);
        _q.premultiply(_dq);
        _prev.copy(_d);
      }
      b.quaternion.copy(_q);
    }
  }
}

/** The first mesh of a loaded model, its geometry with its place in the model baked in, and its material (or null). */
export function armSource(model: Object3D): { geometry: BufferGeometry; material: Material | Material[] } | null {
  model.updateMatrixWorld(true);
  let found: Mesh | null = null;
  model.traverse((o) => { if (!found && (o as Mesh).isMesh) found = o as Mesh; });
  if (!found) return null;
  const m = found as Mesh;
  const inv = new Matrix4().copy(model.matrixWorld).invert();
  return { geometry: m.geometry.clone().applyMatrix4(new Matrix4().multiplyMatrices(inv, m.matrixWorld)), material: m.material };
}

/** A copy of `material` lit from within a little (`color` at `intensity`), for a dark mesh that must read at night. */
export function glowing(material: Material | Material[], color: number, intensity: number): Material | Material[] {
  const one = (m: Material): Material => {
    const c = m.clone() as Material & { emissive?: { setHex(h: number): void }; emissiveIntensity?: number };
    if (c.emissive) { c.emissive.setHex(color); c.emissiveIntensity = intensity; }
    return c;
  };
  return Array.isArray(material) ? material.map(one) : one(material);
}
