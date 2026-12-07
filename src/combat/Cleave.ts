/**
 * Cleave (the reel DgPicT6vX8W, patch_gg; the user's call of 2026-12-07: every hero gets it, on its own key): time
 * stops, the player draws a line across the screen, and on release everything along it is cut clean in two. The cut
 * is the plane through the eye and that screen line; the part on its far side slides off and falls. This module holds
 * the pure geometry; CleaveSystem runs it in the game.
 */
import { BufferGeometry, Float32BufferAttribute, Plane, Vector3, type BufferAttribute, type Camera, type InterleavedBufferAttribute, type Vector2 } from 'three';
import type { GridFootprint } from '../world/Colliders';

const _a = new Vector3(), _b = new Vector3(), _e = new Vector3();

/** The plane through the camera's eye and the screen line `a`–`b` (normalized device coordinates, -1..1). */
export function screenLinePlane(cam: Camera, a: Vector2, b: Vector2): Plane {
  cam.updateMatrixWorld();
  _e.setFromMatrixPosition(cam.matrixWorld);
  _a.set(a.x, a.y, 0.5).unproject(cam).sub(_e);
  _b.set(b.x, b.y, 0.5).unproject(cam).sub(_e);
  const n = new Vector3().crossVectors(_a, _b).normalize();
  // One orientation whichever way the line was drawn: the normal points up (or, for a vertical cut, to the right).
  if (n.y < -1e-6 || (Math.abs(n.y) <= 1e-6 && n.x < 0)) n.negate();
  return new Plane().setFromNormalAndCoplanarPoint(n, _e);
}

/**
 * The direction of the part that comes off: the upper side of a slanted or level cut (the roof slides off the house),
 * or for an upright cut the side away from the caster.
 */
export function cutSide(plane: Plane, caster: Vector3): Vector3 {
  const n = plane.normal.clone();
  if (Math.abs(n.y) > 0.15) return n.y > 0 ? n : n.negate();
  return plane.distanceToPoint(caster) > 0 ? n.negate() : n;
}

/** Total area of a non-indexed or indexed triangle mesh (m²). */
export function triArea(g: BufferGeometry): number {
  const pos = g.attributes.position, idx = g.getIndex();
  const n = (idx ? idx.count : pos.count) / 3;
  const v = (t: number, k: number, o: Vector3) => o.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + k) : t * 3 + k);
  const p0 = new Vector3(), p1 = new Vector3(), p2 = new Vector3();
  let s = 0;
  for (let t = 0; t < n; t++) { v(t, 0, p0); v(t, 1, p1); v(t, 2, p2); s += p1.sub(p0).cross(p2.sub(p0)).length() / 2; }
  return s;
}

type Attr = { name: string; size: number; src: BufferAttribute | InterleavedBufferAttribute; out: number[][] };

/** Component `c` of item `i`, decoded (quantized, normalized and interleaved attributes read as their real values). */
function comp(a: BufferAttribute | InterleavedBufferAttribute, i: number, c: number): number {
  return c === 0 ? a.getX(i) : c === 1 ? a.getY(i) : c === 2 ? a.getZ(i) : a.getW(i);
}

/**
 * Cuts `geo` along `plane` (in the geometry's own frame) into the triangles in `front` of it (the side its normal
 * points to) and `back`; triangles that cross are clipped, with uvs, normals and colours interpolated at the cut, and
 * each keeps its material group. A side with nothing on it is null. Both halves are non-indexed float geometry (Meshy
 * shells are hollow: no cap is needed).
 */
export function splitGeometry(geo: BufferGeometry, plane: Plane): { front: BufferGeometry | null; back: BufferGeometry | null } {
  const index = geo.getIndex();
  const pos = geo.attributes.position;
  const triN = (index ? index.count : pos.count) / 3;
  const vi = (t: number, k: number) => (index ? index.getX(t * 3 + k) : t * 3 + k);
  // The material group of each triangle (one group, 0, when it has none).
  const groups = geo.groups.length ? geo.groups : [{ start: 0, count: triN * 3, materialIndex: 0 }];
  const groupOf = new Int32Array(triN).fill(-1);
  groups.forEach((gr, gi) => { for (let t = Math.floor(gr.start / 3); t < Math.min(triN, Math.floor((gr.start + gr.count) / 3)); t++) groupOf[t] = gi; });
  const names = Object.keys(geo.attributes).filter((k) => k === 'position' || k === 'normal' || k === 'uv' || k === 'color');
  const mk = (): Attr[] => names.map((name) => ({ name, size: geo.attributes[name].itemSize, src: geo.attributes[name] as BufferAttribute, out: groups.map(() => []) }));
  const F = mk(), B = mk();
  const d = new Float32Array(pos.count);
  const p = new Vector3();
  for (let i = 0; i < pos.count; i++) d[i] = plane.distanceToPoint(p.fromBufferAttribute(pos, i));
  // A vertex of the output: an input vertex, or the point `t` of the way from vertex i to j.
  type V = { i: number; j: number; t: number };
  const push = (side: Attr[], g: number, vs: V[]) => {
    for (const a of side) for (const v of vs) for (let c = 0; c < a.size; c++) {
      const x = comp(a.src, v.i, c), y = comp(a.src, v.j, c);
      a.out[g].push(x + (y - x) * v.t);
    }
  };
  const at = (i: number): V => ({ i, j: i, t: 0 });
  const cut = (i: number, j: number): V => ({ i, j, t: d[i] / (d[i] - d[j]) });
  for (let t = 0; t < triN; t++) {
    const g = groupOf[t];
    if (g < 0) continue;
    const ids = [vi(t, 0), vi(t, 1), vi(t, 2)];
    const inF = ids.map((i) => d[i] >= 0);
    const nF = inF.filter(Boolean).length;
    if (nF === 3) { push(F, g, ids.map(at)); continue; }
    if (nF === 0) { push(B, g, ids.map(at)); continue; }
    // Rotate so the lone vertex (alone on its side) comes first, keeping the winding.
    const lone = nF === 1 ? inF.indexOf(true) : inF.indexOf(false);
    const [a, b, c] = [ids[lone], ids[(lone + 1) % 3], ids[(lone + 2) % 3]];
    const ab = cut(a, b), ac = cut(a, c);
    const loneSide = nF === 1 ? F : B, pairSide = nF === 1 ? B : F;
    push(loneSide, g, [at(a), ab, ac]);
    push(pairSide, g, [ab, at(b), at(c)]);
    push(pairSide, g, [ab, at(c), ac]);
  }
  const build = (side: Attr[]) => {
    const pos0 = side[0];
    const total = pos0.out.reduce((n, o) => n + o.length, 0);
    if (!total) return null;
    const out = new BufferGeometry();
    for (const a of side) out.setAttribute(a.name, new Float32BufferAttribute(a.out.flat(), a.size));
    // One draw group per material that has triangles on this side.
    let start = 0;
    pos0.out.forEach((o, gi) => {
      const n = o.length / 3;
      if (n) out.addGroup(start, n, groups[gi].materialIndex ?? 0);
      start += n;
    });
    out.computeBoundingSphere(); out.computeBoundingBox();
    return out;
  };
  return { front: build(F), back: build(B) };
}

/**
 * The collider of what is left standing: each cell of the grid `f` keeps only the part of its column on the kept side
 * of `plane` (`gone` points to the side that came off). A level or slanted cut lowers the columns to the cut; an
 * upright one empties the columns past it. Returns a new grid; `f` is untouched.
 */
export function cutGrid(f: GridFootprint, plane: Plane, gone: Vector3): GridFootprint {
  const data = new Uint8Array(f.data);
  const sign = plane.normal.dot(gone) >= 0 ? 1 : -1;
  // Along the gone side: s(x, y, z) = sign * (n · p + d) > 0 is cut off.
  const nx = plane.normal.x * sign, ny = plane.normal.y * sign, nz = plane.normal.z * sign, d = plane.constant * sign;
  const c = Math.cos(f.rotY), s = Math.sin(f.rotY);
  let top = f.base;
  for (let k = 0; k < f.nz; k++) for (let i = 0; i < f.nx; i++) {
    const o = (k * f.nx + i) * 3;
    if (data[o + 2] === 0) continue;
    const lx = f.minX + (i + 0.5) * f.cell, lz = f.minZ + (k + 0.5) * f.cell;
    const gx = f.x + lx * c + lz * s, gz = f.z - lx * s + lz * c;
    const flat = nx * gx + nz * gz + d;
    let bins = data[o + 2];
    if (Math.abs(ny) < 0.05) {
      // Upright: the whole column goes or stays, by its middle.
      const mid = f.base + (bins * f.unit) / 2;
      if (flat + ny * mid > 0) bins = 0;
    } else if (ny > 0) {
      // Cut off above y0: the column ends there.
      const y0 = -flat / ny;
      const cutBin = Math.max(0, Math.floor((y0 - f.base) / f.unit));
      // (A cut through an arch's open passage, between its low part and its overhang: only the low part stays.)
      const low = data[o], bottom = data[o + 1];
      if (bottom !== 255 && cutBin >= low && cutBin < bottom) bins = low;
      else bins = Math.min(bins, cutBin);
    } else {
      // Cut off below y0 (an overhang's underside): what is left floats, so the column goes when y0 is above its top.
      const y0 = -flat / ny;
      if (y0 >= f.base + bins * f.unit) bins = 0;
    }
    if (bins === 0) { data[o] = 0; data[o + 1] = 255; data[o + 2] = 0; continue; }
    data[o + 2] = bins;
    if (data[o + 1] !== 255 && data[o + 1] >= bins) data[o + 1] = 255;
    if (data[o] >= bins) data[o] = 0;
    top = Math.max(top, f.base + bins * f.unit);
  }
  return { ...f, data, top };
}
