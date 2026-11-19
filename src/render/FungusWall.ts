import { BufferAttribute, BufferGeometry, Box3, Color, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, type Mesh, type MeshStandardMaterial, type Object3D, Quaternion, Vector3 } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patchGlowCap } from './Materials';
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js';
import { CAP as BIG_CAP, type Fungus, type FungusSlice, FUNGUS, fungusCap, fungusLayout, fungusStalk } from '../player/MushroomRise';

/** Most tiny mushrooms drawn at once (the packed wall is ~13 a metre of height per slice; the newest are drawn first). */
const CAP = 14000;
/** Seconds a tiny mushroom takes to pop out. */
const POP = 0.18;
/** The drawn mushroom stands this many cap radii tall before its squat (h): the big cap's shape too. */
const TALL = BIG_CAP.tall;

/** Most big caps drawn at once (one a walk). */
const CAPS = 8;
/** The fungus thins over this far (m) before a walk's cap, so the stalk's neck and the cap stand clear. */
const NECK = 1.6;

/** Most stalk pieces drawn (one a slice). */
const STALK_CAP = FUNGUS.maxSlices + 40;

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
  /** The big mushroom's stalk: a tapered tube a piece, its stem's pale colour. */
  private stalk: InstancedMesh | null = null;
  /** The big cap at each walk's end: the island's giant mushroom itself, painted and glowing, full detail. */
  private capMesh: InstancedMesh | null = null;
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
    {
      // (The cap keeps the model's own geometry, uvs and paint: positions normalized like the tiny ones.)
      const cg = srcGeo.clone();
      cg.applyMatrix4(m.matrixWorld);
      cg.translate(-c.x, -box.min.y, -c.z);
      cg.scale(1 / capR, TALL / Math.max(0.01, size.y), 1 / capR);
      if (!cg.getAttribute('normal')) cg.computeVertexNormals();
      // Only its head and the top of its stem: the stalk runs up into the stem (no roots hanging in the air).
      {
        const cp = cg.getAttribute('position'), ci0 = cg.getIndex();
        const cutY = BIG_CAP.cut * TALL;
        const keep: number[] = [];
        const tris = ci0 ? ci0.count / 3 : cp.count / 3;
        for (let t = 0; t < tris; t++) {
          const a = ci0 ? ci0.getX(t * 3) : t * 3, b = ci0 ? ci0.getX(t * 3 + 1) : t * 3 + 1, c2 = ci0 ? ci0.getX(t * 3 + 2) : t * 3 + 2;
          if (Math.max(cp.getY(a), cp.getY(b), cp.getY(c2)) >= cutY) keep.push(a, b, c2);
        }
        cg.setIndex(keep);
      }
      const cm = ((Array.isArray(m.material) ? m.material[0] : m.material) as MeshStandardMaterial).clone();
      patchGlowCap(cm, TALL * 0.55, new Color(0.2, 0.45, 1.0));
      const ci = new InstancedMesh(cg, cm, CAPS);
      ci.instanceMatrix.setUsage(DynamicDrawUsage);
      ci.count = 0;
      ci.frustumCulled = false;
      ci.castShadow = true;
      ci.receiveShadow = true;
      ci.name = 'wren-fungus-cap';
      this.group.add(ci);
      this.capMesh = ci;
    }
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
      // (A unit tube standing on its foot, lumpy like a stem, not a turned pole; capped so its ends never show hollow.)
      const tube = new CylinderGeometry(0.92, 1, 1, 14, 3, false).translate(0, 0.5, 0);
      const tp = tube.getAttribute('position');
      for (let i = 0; i < tp.count; i++) {
        const x = tp.getX(i), y = tp.getY(i), z = tp.getZ(i), a = Math.atan2(z, x);
        const k = 1 + 0.12 * Math.sin(a * 3 + y * 5) + 0.07 * Math.sin(a * 7 - y * 9);
        tp.setXYZ(i, x * k, y, z * k);
      }
      tube.computeVertexNormals();
      const stem = mat.clone();
      stem.color.set(0x7d88b8);
      patchGlowCap(stem, 0.5, new Color(0.03, 0.07, 0.22));
      const st = new InstancedMesh(tube, stem, STALK_CAP);
      st.instanceMatrix.setUsage(DynamicDrawUsage);
      st.count = 0;
      st.frustumCulled = false;
      st.receiveShadow = true;
      st.name = 'wren-fungus-stalk';
      this.group.add(st);
      this.stalk = st;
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
    // Each walk's cap: the fungus thins toward it (its neck).
    const caps = new Map<number, FungusSlice>();
    for (const s of slices) if (s.cap) caps.set(s.walk, s);
    // Newest first: past the cap, what goes undrawn is the oldest, already shrinking away, never the wall under her.
    for (let j = slices.length - 1; j >= 0; j--) {
      const s = slices[j];
      let d = this.drawn.get(s);
      if (!d) { d = this.layout(s); this.drawn.set(s, d); }
      const cap = caps.get(s.walk);
      const back = cap ? cap.along - s.along + Math.abs(cap.top - s.top) : NECK;
      const neck = back >= NECK ? 1 : 0.3 + 0.7 * (back / NECK) * (back / NECK);
      const k0 = scale(s) * neck;
      for (let i = 0; i < d.items.length && n < CAP; i++) {
        const f = d.items[i];
        // (Coming down in place, what stood above her feet is gone.)
        if (f.y > s.top + 0.02) continue;
        const pop = Math.min(1, Math.max(0, (s.t - f.delay) / POP));
        if (pop <= 0 || k0 <= 0) continue;
        const k = (1 - (1 - pop) * (1 - pop)) * k0;
        if (k >= 1 - 1e-6) arr.set(d.mats.subarray(i * 16, i * 16 + 16), n * 16);
        else { this.compose(f, k); _m.toArray(arr, n * 16); }
        n++;
      }
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
    // The big cap at each walk's end, what she stands on (full size while it stands: it moves on with her each slice).
    const cm = this.capMesh;
    if (cm) {
      const ca = cm.instanceMatrix.array as Float32Array;
      let c = 0;
      for (const s of caps.values()) {
        const k = scale(s);
        if (k <= 0 || c >= CAPS) continue;
        this.compose(fungusCap(s), k);
        _m.toArray(ca, c * 16);
        c++;
      }
      cm.count = c;
      cm.instanceMatrix.needsUpdate = true;
    }
    // The stalk running through it all, growing as each slice pops and shrinking away with it.
    const st = this.stalk;
    if (!st) return;
    const sa = st.instanceMatrix.array as Float32Array;
    let m = 0;
    for (const p of fungusStalk(slices)) {
      if (m >= STALK_CAP) break;
      const k = scale(p.slice) * Math.min(1, p.slice.t / 0.2);
      if (k <= 0) continue;
      _axis.set(p.bx - p.ax, p.by - p.ay, p.bz - p.az);
      const len = _axis.length();
      if (len < 1e-3) continue;
      _axis.divideScalar(len);
      _q.setFromUnitVectors(_up, _axis);
      // (A little longer than the gap, so the joins overlap.)
      _s.set(p.r * k, (len + p.r * 0.6) * k, p.r * k);
      _p.set(p.ax - _axis.x * p.r * 0.3, p.ay - _axis.y * p.r * 0.3, p.az - _axis.z * p.r * 0.3);
      _m.compose(_p, _q, _s);
      _m.toArray(sa, m * 16);
      m++;
    }
    st.count = m;
    st.instanceMatrix.needsUpdate = true;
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
    if (this.stalk) this.stalk.count = 0;
    if (this.capMesh) this.capMesh.count = 0;
  }
}
