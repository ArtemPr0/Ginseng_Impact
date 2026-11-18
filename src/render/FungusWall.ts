import { BufferAttribute, BufferGeometry, Box3, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, type Mesh, type MeshStandardMaterial, type Object3D, Quaternion, Vector3 } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patchGlowCap } from './Materials';
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js';
import { type Fungus, type FungusSlice, fungusLayout } from '../player/MushroomRise';

/** Most tiny mushrooms drawn at once (the packed wall is ~13 a metre of height per slice; the newest are drawn first). */
const CAP = 14000;
/** Seconds a tiny mushroom takes to pop out. */
const POP = 0.18;
/** The drawn mushroom stands this many cap radii tall before its squat (h). */
const TALL = 1.6;

interface Drawn { items: Fungus[]; mats: Float32Array; top: number }

const _m = new Matrix4();
const _q = new Quaternion();
const _qt = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();
const _axis = new Vector3();
const _up = new Vector3(0, 1, 0);

/**
 * Wren's fungus wall drawn (MushroomRise.FungusWalk, fungusLayout): one instanced copy of the giant-mushroom model,
 * simplified to a few hundred triangles (thousands are drawn), each tiny mushroom popping out after its delay and the
 * whole slice shrinking away at the end. Rebuilt each frame from the standing slices (a few thousand matrices).
 */
export class FungusWall {
  readonly group = new Group();
  private mesh: InstancedMesh | null = null;
  private loading = false;
  private readonly drawn = new Map<FungusSlice, Drawn>();

  /** The mushroom model (the first mesh in it): normalized to a unit cap radius standing on its foot, then simplified. */
  setModel(src: Object3D): void {
    if (this.mesh || this.loading) return;
    let mesh: Mesh | null = null;
    src.traverse((o) => { if (!mesh && (o as Mesh).isMesh) mesh = o as Mesh; });
    if (!mesh) return;
    const m = mesh as Mesh;
    this.loading = true;
    m.updateWorldMatrix(true, false);
    // Shape only (no texture: tiny ones need no paint, and without uv seams the simplifier can weld it down to a few
    // hundred triangles); the cap glows the island's blue.
    // (Unpacked into plain floats first: the file's positions may be quantized or interleaved.)
    const srcGeo = m.geometry as BufferGeometry, pos = srcGeo.getAttribute('position'), idx = srcGeo.getIndex();
    const n = idx ? idx.count : pos.count;
    const flat = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = idx ? idx.getX(i) : i; flat[i * 3] = pos.getX(v); flat[i * 3 + 1] = pos.getY(v); flat[i * 3 + 2] = pos.getZ(v); }
    let geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(flat, 3));
    geo.applyMatrix4(m.matrixWorld);
    geo = mergeVertices(geo);
    const box = new Box3().setFromBufferAttribute(geo.getAttribute('position') as never);
    const size = box.getSize(new Vector3()), c = box.getCenter(new Vector3());
    const capR = Math.max(size.x, size.z) / 2 || 1;
    geo.translate(-c.x, -box.min.y, -c.z);
    geo.scale(1 / capR, TALL / Math.max(0.01, size.y), 1 / capR);
    const mat = ((Array.isArray(m.material) ? m.material[0] : m.material) as MeshStandardMaterial).clone();
    mat.map = null;
    mat.normalMap = null;
    mat.color.set(0x9aa6d6);
    patchGlowCap(mat, TALL * 0.55, new Color(0.14, 0.34, 1.0));
    const done = (g: BufferGeometry) => {
      g.computeVertexNormals();
      g.computeBoundingSphere();
      const im = new InstancedMesh(g, mat, CAP);
      im.instanceMatrix.setUsage(DynamicDrawUsage);
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = false;
      im.receiveShadow = true;
      im.name = 'wren-fungus';
      this.group.add(im);
      this.mesh = im;
    };
    const verts = geo.getAttribute('position').count;
    new SimplifyModifier().modify(geo, Math.max(0, verts - 150)).then(done, () => done(geo));
  }

  /** Draws the standing slices; `scale` is how much of a slice still stands (FungusWalk.scale). */
  update(slices: readonly FungusSlice[], scale: (s: FungusSlice) => number): void {
    for (const s of this.drawn.keys()) if (!slices.includes(s)) this.drawn.delete(s);
    const im = this.mesh;
    if (!im) return;
    const arr = im.instanceMatrix.array as Float32Array;
    let n = 0;
    // Newest first: past the cap, what goes undrawn is the oldest, already shrinking away, never the wall under her.
    for (let j = slices.length - 1; j >= 0; j--) {
      const s = slices[j];
      let d = this.drawn.get(s);
      if (!d) { d = this.layout(s); this.drawn.set(s, d); }
      const k0 = scale(s);
      for (let i = 0; i < d.items.length && n < CAP; i++) {
        const f = d.items[i];
        // (Coming down in place, what stood above her feet is gone.)
        if (f.y > s.top + 0.02) continue;
        const pop = Math.min(1, Math.max(0, (s.t - f.delay) / POP));
        if (pop <= 0 || k0 <= 0) continue;
        const k = (1 - (1 - pop) * (1 - pop)) * k0;
        if (k >= 1) arr.set(d.mats.subarray(i * 16, i * 16 + 16), n * 16);
        else { this.compose(f, k); _m.toArray(arr, n * 16); }
        n++;
      }
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
  }

  private layout(s: FungusSlice): Drawn {
    const items = fungusLayout(s);
    const mats = new Float32Array(items.length * 16);
    items.forEach((f, i) => { this.compose(f, 1); _m.toArray(mats, i * 16); });
    return { items, mats, top: s.top };
  }

  /** Its matrix at `k` of full size: spun about its stem, tilted toward (tx, tz), squat by h. */
  private compose(f: Fungus, k: number): void {
    _q.setFromAxisAngle(_up, f.yaw);
    _axis.set(f.tz, 0, -f.tx).normalize();
    _qt.setFromAxisAngle(_axis, f.tilt);
    _q.premultiply(_qt);
    const r = Math.max(1e-4, f.r * k);
    _s.set(r, r * f.h, r);
    _p.set(f.x, f.y, f.z);
    _m.compose(_p, _q, _s);
  }

  clear(): void {
    this.drawn.clear();
    if (this.mesh) this.mesh.count = 0;
  }
}
