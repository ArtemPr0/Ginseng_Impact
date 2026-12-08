/**
 * The ice Wren surfs on (DfwNbybgw7w: a pale blue ribbon, its surface cracked white, curving up into the air): one
 * dynamic slab strip for every ride's pieces (player/IceSurf), a flat top where he rode, a thin underside, two edges;
 * melting, it thins away. A cold ice material with a canvas of white cracks along it and a faint cyan glow under the
 * moon (the design rule: what glows is cold).
 */
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Mesh, MeshStandardMaterial, RepeatWrapping, type Texture } from 'three';
import { SURF, type IceSeg } from '../player/IceSurf';

const MAX = 600;
/** Verts per span: four faces of two triangles. */
const PER = 24;
/** How thick the slab is under its top (m). */
const THICK = 0.28;

/** White cracks on pale blue ice, tiling along the ribbon. */
function crackTexture(): Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, '#5f9fcf'); grad.addColorStop(0.18, '#a8d6f2'); grad.addColorStop(0.5, '#cfeaff'); grad.addColorStop(0.82, '#a8d6f2'); grad.addColorStop(1, '#5f9fcf');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 256);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Darker veins under the surface, then the white cracks across it (the reel's "cracked white surface").
  g.strokeStyle = 'rgba(40,90,140,0.45)';
  for (let i = 0; i < 10; i++) {
    g.lineWidth = 2 + rnd() * 3;
    g.beginPath();
    let x = rnd() * 128, y = rnd() * 256;
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 50; y += (rnd() - 0.3) * 60; g.lineTo(x, y); }
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  for (let i = 0; i < 22; i++) {
    g.lineWidth = 1 + rnd() * 2.2;
    g.beginPath();
    let x = rnd() * 128, y = rnd() * 256;
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (rnd() - 0.5) * 40; y += (rnd() - 0.3) * 50; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

export class IceRibbon {
  readonly mesh: Mesh;
  private readonly pos = new Float32Array(MAX * PER * 3);
  private readonly nor = new Float32Array(MAX * PER * 3);
  private readonly uv = new Float32Array(MAX * PER * 2);
  private n = 0;

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new BufferAttribute(this.uv, 2));
    g.setDrawRange(0, 0);
    const map = crackTexture();
    const m = new MeshStandardMaterial({
      color: 0xffffff, map, roughness: 0.12, metalness: 0.1, emissive: new Color(0x2a6ea8), emissiveIntensity: 0.18,
      transparent: true, opacity: 0.93, side: DoubleSide,
    });
    m.forceSinglePass = true;
    this.mesh = new Mesh(g, m);
    this.mesh.name = 'ice-ribbon';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }

  /** Frees its geometry, material and crack texture (a friend who surfed has left). */
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    const m = this.mesh.material as MeshStandardMaterial;
    m.map?.dispose();
    m.dispose();
  }

  /** Triangles drawn (tests). */
  get triangles(): number { return this.n / 3; }

  /** The drawn box (tests). */
  bounds(): { minX: number; maxX: number; maxY: number } {
    let minX = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < this.n; i++) { minX = Math.min(minX, this.pos[i * 3]); maxX = Math.max(maxX, this.pos[i * 3]); maxY = Math.max(maxY, this.pos[i * 3 + 1]); }
    return { minX, maxX, maxY };
  }

  update(segs: readonly IceSeg[], scale: (s: IceSeg) => number): void {
    this.n = 0;
    let along = 0;
    for (let i = 1; i < segs.length && this.n + PER <= MAX * PER; i++) {
      const a = segs[i - 1], b = segs[i];
      if (a.ride !== b.ride) { along = 0; continue; }
      const ka = scale(a), kb = scale(b);
      if (ka <= 0 && kb <= 0) continue;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const u0 = along / 2, u1 = (along += len) / 2;
      this.span(a, ka, u0, b, kb, u1);
    }
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.n);
    for (const k of ['position', 'normal', 'uv']) (g.getAttribute(k) as BufferAttribute).needsUpdate = true;
  }

  /** One span of slab from piece `a` to piece `b` (each `k` of its full width and depth standing). */
  private span(a: IceSeg, ka: number, ua: number, b: IceSeg, kb: number, ub: number): void {
    const wa = (SURF.width / 2) * ka, wb = (SURF.width / 2) * kb;
    // Across the ribbon at each end (its own heading's side).
    const sax = -a.dz * wa, saz = a.dx * wa, sbx = -b.dz * wb, sbz = b.dx * wb;
    const ta = a.top, tb = b.top, da = a.top - THICK * ka, db = b.top - THICK * kb;
    // Corners: A left/right, top/bottom; B likewise.
    const ALt = [a.x - sax, ta, a.z - saz], ARt = [a.x + sax, ta, a.z + saz], ALb = [a.x - sax, da, a.z - saz], ARb = [a.x + sax, da, a.z + saz];
    const BLt = [b.x - sbx, tb, b.z - sbz], BRt = [b.x + sbx, tb, b.z + sbz], BLb = [b.x - sbx, db, b.z - sbz], BRb = [b.x + sbx, db, b.z + sbz];
    const side = [-a.dz, 0, a.dx];
    this.quad(ALt, ARt, BRt, BLt, [0, 1, 0], [0, ua], [1, ua], [1, ub], [0, ub]);
    this.quad(ARb, ALb, BLb, BRb, [0, -1, 0], [1, ua], [0, ua], [0, ub], [1, ub]);
    this.quad(ARt, ARb, BRb, BRt, side, [1, ua], [0.9, ua], [0.9, ub], [1, ub]);
    this.quad(ALb, ALt, BLt, BLb, [-side[0], 0, -side[2]], [0.1, ua], [0, ua], [0, ub], [0.1, ub]);
  }

  private quad(p0: number[], p1: number[], p2: number[], p3: number[], nrm: number[], t0: number[], t1: number[], t2: number[], t3: number[]): void {
    for (const [p, t] of [[p0, t0], [p1, t1], [p2, t2], [p0, t0], [p2, t2], [p3, t3]] as const) {
      const i = this.n++;
      this.pos.set(p, i * 3);
      this.nor.set(nrm, i * 3);
      this.uv.set(t, i * 2);
    }
  }
}
