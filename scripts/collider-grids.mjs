#!/usr/bin/env -S node --experimental-strip-types
/**
 * Bakes a collision height grid for every static model in public/models, so a placed building is exactly as
 * solid as it looks (no walking through walls, no invisible blocks where a model is smaller than its old box).
 *
 *   node --experimental-strip-types scripts/collider-grids.mjs        → src/data/colliderGrids.ts
 *
 * The grid lives in the model's normalised frame (the one ModelRig builds: scaled to the registry height,
 * centred on x/z, feet at y = 0, registry yaw applied), in units of the model's height, so it follows the
 * registry height and any placement scale. Each cell stores three levels (bins of BINS over the model's height):
 *   low    top of the part that stands on the ground (plinth, wall, column); 0 = nothing on the ground
 *   bottom where the overhead part starts (arch vault, eaves, floating deck); 255 = no overhead part
 *   top    highest geometry in the cell; 0 = empty cell
 * A gap of at least CLEARANCE metres separates "low" from "overhead", so a character walks under arches,
 * bridges and floating islands but not through walls.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// Paths below are relative to the repository root, wherever the script is run from.
process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const { MODELS } = await import('../src/data/models.ts');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const BINS = 128;
/** Cells along the model's longest horizontal side. */
const CELLS = 40;
/** Finer grids for buildings people walk into (the cathedral's nave, entered through the arch at its east end; the castle's
 * courtyard, entered through its south gate). */
const CELLS_FOR = { cathedral: 120, castle: 110 };
const CLEARANCE = 2.1;
/** Models that move or are characters never get a grid (their colliders, if any, are written by hand). */
/** Closed buildings whose enclosed hollow insides are made solid (open halls, pavilions and arches are not listed). */
const CLOSED = new Set(['church', 'treehouse', 'tavern', 'village-house', 'observatory', 'purple-house', 'round-tower', 'sunken-tavern', 'face-tree', 'head', 'world-tree']);
const SKIP = new Set(['knight', 'archer', 'wizard', 'staff', 'greatsword', 'causeway-segment', 'chasm-bridge', 'causeway-stairs', 'checker-road', 'stepping-stone']);

function transformPoint(m, x, y, z) {
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}

async function trianglesOf(path) {
  const doc = await io.read(path);
  const root = doc.getRoot();
  if (root.listSkins().length) return null;
  const tris = [];
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const n = pos.getCount();
      const world = new Float32Array(n * 3);
      const v = [0, 0, 0];
      for (let i = 0; i < n; i++) { pos.getElement(i, v); const w = transformPoint(m, v[0], v[1], v[2]); world[i * 3] = w[0]; world[i * 3 + 1] = w[1]; world[i * 3 + 2] = w[2]; }
      const idx = prim.getIndices()?.getArray();
      const count = idx ? idx.length : n;
      for (let i = 0; i < count; i += 3) {
        const a = idx ? idx[i] : i, b = idx ? idx[i + 1] : i + 1, c = idx ? idx[i + 2] : i + 2;
        tris.push(world[a * 3], world[a * 3 + 1], world[a * 3 + 2], world[b * 3], world[b * 3 + 1], world[b * 3 + 2], world[c * 3], world[c * 3 + 1], world[c * 3 + 2]);
      }
    }
  }
  return new Float32Array(tris);
}

/**
 * Halls entered by a door, the camera under their vault: a second grid, `<id>:inside`, of what there is to stand on and
 * bump into under the roof, at this many cells along the longest side. (The plain grid of such a shell is its outside:
 * its roof is its top, so the rooms built in it had hand-made floors that did not match the mesh: the throne hall's was
 * 0.27 m under the floor one sees and its rock banks were not solid, the playtest of 2026-12-26.)
 */
const INSIDE = {
  // (Its sixteen pillars, as the rooms built in it stand them, CastleHall.ts and LuneCastle.ts: cylinders of 1.2 m,
  // [x, z, r] in metres from its middle. No way out of a pit is counted through one.)
  'galaxy-hall': { cells: 108, walls: [-11.5, -7.5, 7.5, 11.5].flatMap((x) => [-11.5, -5, 4, 10.5].map((z) => [x, z, 1.2])) },
};
/** The inside grid's heights stop here (m): finer bins for the floor, and nothing stands taller in a hall. */
const INSIDE_TOP = 6;
/** Air under a face that looks down, for it to be a roof and not a lip of the rock below it (m). */
const INSIDE_ROOM = 1.5;

/** A pit deeper than this under its lowest way out is filled to that way's height (m): under the hero's step (0.5 m). */
const INSIDE_OUT = 0.4;

/**
 * A cell with no surface of its own takes the highest of its neighbours'. Steep rock has only faces that look sideways:
 * under such a cell lay the box below the floor, a pit a quarter of a metre wide between the rock and the pillar it
 * holds (played 2026-12-26 in Yung Lune's hall: the hero dropped into one and could not walk out).
 */
function fillEmpty(bins, nx, nz) {
  for (;;) {
    const add = [];
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      if (bins[k * nx + i] > 0) continue;
      let top = 0;
      for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
        const ni = i + di, nk = k + dk;
        if (ni >= 0 && nk >= 0 && ni < nx && nk < nz) top = Math.max(top, bins[nk * nx + ni]);
      }
      if (top > 0) add.push(k * nx + i, top);
    }
    if (!add.length) return;
    for (let j = 0; j < add.length; j += 2) bins[add[j]] = add[j + 1];
  }
}

/**
 * No pit one cannot walk out of. For every cell, the lowest way from it to `seed` (the hall's middle) is as high as its
 * highest cell; a cell lying more than `out` bins under its own way is raised to it (a crevice in the rock, a pocket of
 * floor behind a boulder: closed over at their rim). No way passes through a `shut` cell (a pillar stands there).
 */
function drain(bins, nx, nz, seed, out, shut) {
  const FAR = 1 << 30;
  const way = new Int32Array(nx * nz).fill(FAR);
  way[seed] = bins[seed];
  // (A heap of [way, cell] pairs, lowest way first.)
  const heap = [[way[seed], seed]];
  const push = (e) => { heap.push(e); for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [w, c] = pop();
    if (w > way[c]) continue;
    const i = c % nx, k = (c - i) / nx;
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nk = k + dk;
      if (ni < 0 || nk < 0 || ni >= nx || nk >= nz) continue;
      const n = nk * nx + ni, via = Math.max(w, bins[n]);
      if (!shut[n] && via < way[n]) { way[n] = via; push([via, n]); }
    }
  }
  // (A cell no way reaches, shut in by pillars: as high as the grid goes.)
  // (A cell at a pillar's edge, part of it under the pillar: by the way of the open cell beside it.)
  for (let c = 0; c < nx * nz; c++) {
    if (!shut[c]) continue;
    const i = c % nx, k = (c - i) / nx;
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nk = k + dk;
      if (ni < 0 || nk < 0 || ni >= nx || nk >= nz) continue;
      const n = nk * nx + ni;
      if (!shut[n] && way[n] < FAR) way[c] = Math.min(way[c], Math.max(way[n], bins[c]));
    }
  }
  for (let c = 0; c < nx * nz; c++) {
    if (way[c] === FAR) { if (!shut[c]) bins[c] = BINS; continue; }
    if (way[c] - bins[c] > out) bins[c] = way[c];
  }
}

/** The model's triangles in ModelRig's frame, in units of its height: scaled along `fit`, centred on x/z, feet at 0, the registry yaw. */
function normalise(def, raw) {
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < raw.length; i += 3) {
    const x = raw[i], y = raw[i + 1], z = raw[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const size = { x: maxX - minX, y: maxY - minY, z: maxZ - minZ };
  const H = def.height;
  const s = H / Math.max(1e-6, size[def.fit ?? 'y']);
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const yaw = def.yaw ?? 0, cy = Math.cos(yaw), sy = Math.sin(yaw);
  const pts = new Float32Array(raw.length);
  let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity, yMax = 0;
  for (let i = 0; i < raw.length; i += 3) {
    const X = ((raw[i] - cx) * s) / H, Z = ((raw[i + 2] - cz) * s) / H;
    const Y = ((raw[i + 1] - minY) * s + (def.yOffset ?? 0)) / H;
    const xr = X * cy + Z * sy, zr = -X * sy + Z * cy;
    pts[i] = xr; pts[i + 1] = Y; pts[i + 2] = zr;
    if (xr < bx0) bx0 = xr; if (xr > bx1) bx1 = xr; if (zr < bz0) bz0 = zr; if (zr > bz1) bz1 = zr; if (Y > yMax) yMax = Y;
  }
  return { pts, bx0, bx1, bz0, bz1, yMax, H };
}

/**
 * The inside of a hall: per cell the highest face that looks up with no roof under it (any other face with room beneath
 * it ends the climb: the vault, its steep ribs and what hangs from it are left out; a wall rising straight from the
 * rock it stands on has no room beneath it and is passed). [surface, 255, surface] per cell, so the game reads it like
 * any grid with nothing overhead.
 */
function bakeInside(def, raw, { cells, walls = [] }) {
  const { pts, bx0, bx1, bz0, bz1, H } = normalise(def, raw);
  const cell = Math.max(bx1 - bx0, bz1 - bz0) / cells;
  const nx = Math.max(1, Math.ceil((bx1 - bx0) / cell)), nz = Math.max(1, Math.ceil((bz1 - bz0) / cell));
  const yMax = INSIDE_TOP / H;
  /** Per cell: [height, +1 a face that looks up | -1 any other] pairs. */
  const faces = Array.from({ length: nx * nz }, () => []);
  const spacing = cell * 0.45;
  for (let t = 0; t < pts.length; t += 9) {
    const ax = pts[t], ay = pts[t + 1], az = pts[t + 2], bxp = pts[t + 3], byp = pts[t + 4], bzp = pts[t + 5], cxp = pts[t + 6], cyp = pts[t + 7], czp = pts[t + 8];
    const ux = bxp - ax, uy = byp - ay, uz = bzp - az, vx = cxp - ax, vy = cyp - ay, vz = czp - az;
    const nxx = uy * vz - uz * vy, nyy = uz * vx - ux * vz, nzz = ux * vy - uy * vx;
    const len = Math.hypot(nxx, nyy, nzz);
    if (len < 1e-14) continue;
    const up = nyy / len > 0.35;
    const e = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(cxp - bxp, cyp - byp, czp - bzp));
    const n = Math.min(240, Math.max(1, Math.ceil(e / spacing)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, w = 1 - u - v;
      const x = ax * w + bxp * u + cxp * v, y = ay * w + byp * u + cyp * v, z = az * w + bzp * u + czp * v;
      const ci = Math.min(nx - 1, Math.max(0, Math.floor((x - bx0) / cell))), ck = Math.min(nz - 1, Math.max(0, Math.floor((z - bz0) / cell)));
      faces[ck * nx + ci].push(y * H, up ? 1 : -1);
    }
  }
  const bins = new Int32Array(nx * nz);
  for (let c = 0; c < nx * nz; c++) {
    const f = faces[c];
    const order = Array.from({ length: f.length / 2 }, (_, i) => i).sort((p, q) => f[p * 2] - f[q * 2]);
    let surface = -1;
    for (const i of order) {
      const y = f[i * 2];
      // (Over a floor, a face that far above it with nothing between is overhead as well, whichever way it looks: a
      // floor does not climb that far without a side.)
      if (y - Math.max(0, surface) >= INSIDE_ROOM && (surface >= 0 || f[i * 2 + 1] < 0)) break;
      if (f[i * 2 + 1] > 0) surface = y;
    }
    bins[c] = surface < 0 ? 0 : Math.min(BINS, Math.max(1, Math.ceil((surface / INSIDE_TOP) * BINS)));
  }
  fillEmpty(bins, nx, nz);
  const shut = new Uint8Array(nx * nz);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = (bx0 + (i + 0.5) * cell) * H, z = (bz0 + (k + 0.5) * cell) * H;
    if (walls.some(([wx, wz, r]) => Math.hypot(x - wx, z - wz) < r + cell * H * 0.5)) shut[k * nx + i] = 1;
  }
  drain(bins, nx, nz, Math.floor(-bz0 / cell) * nx + Math.floor(-bx0 / cell), Math.floor((INSIDE_OUT / INSIDE_TOP) * BINS), shut);
  const data = new Uint8Array(nx * nz * 3);
  let solid = 0;
  for (let c = 0; c < nx * nz; c++) {
    if (bins[c] > 0) solid++;
    data[c * 3] = bins[c]; data[c * 3 + 1] = 255; data[c * 3 + 2] = bins[c];
  }
  return { minX: +bx0.toFixed(5), minZ: +bz0.toFixed(5), cell: +cell.toFixed(6), nx, nz, yMax: +yMax.toFixed(5), trunk: 0, solid, data: Buffer.from(data).toString('base64') };
}

function bake(id, def, raw) {
  // Normalise exactly like ModelRig: scale to height along `fit`, centre x/z, feet at 0, then the registry yaw.
  const { pts, bx0, bx1, bz0, bz1, yMax, H } = normalise(def, raw);
  const cell = Math.max(bx1 - bx0, bz1 - bz0) / (CELLS_FOR[id] ?? CELLS);
  const nx = Math.max(1, Math.ceil((bx1 - bx0) / cell)), nz = Math.max(1, Math.ceil((bz1 - bz0) / cell));
  const words = BINS / 32;
  const mask = new Uint32Array(nx * nz * words);
  const mark = (x, y, z) => {
    const i = Math.min(nx - 1, Math.max(0, Math.floor((x - bx0) / cell)));
    const k = Math.min(nz - 1, Math.max(0, Math.floor((z - bz0) / cell)));
    const b = Math.min(BINS - 1, Math.max(0, Math.floor((y / yMax) * BINS)));
    mask[(k * nx + i) * words + (b >> 5)] |= 1 << (b & 31);
  };
  // Sample every triangle densely enough that it touches each cell and bin it passes through.
  const spacing = Math.min(cell, yMax / BINS) * 0.7;
  for (let t = 0; t < pts.length; t += 9) {
    const ax = pts[t], ay = pts[t + 1], az = pts[t + 2], bxp = pts[t + 3], byp = pts[t + 4], bzp = pts[t + 5], cxp = pts[t + 6], cyp = pts[t + 7], czp = pts[t + 8];
    const e = Math.max(Math.hypot(bxp - ax, byp - ay, bzp - az), Math.hypot(cxp - ax, cyp - ay, czp - az), Math.hypot(cxp - bxp, cyp - byp, czp - bzp));
    const n = Math.min(160, Math.max(1, Math.ceil(e / spacing)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, w = 1 - u - v;
      mark(ax * w + bxp * u + cxp * v, ay * w + byp * u + cyp * v, az * w + bzp * u + czp * v);
    }
  }
  // Solid insides: a vertical ray through each cell centre crosses a closed surface an even number of times, and
  // everything between the 1st/2nd, 3rd/4th... crossing is inside the model (a castle keep is solid, the air
  // under an arch vault is not). Cells with an odd count (an open mesh) keep only their sampled surface.
  const crossings = Array.from({ length: nx * nz }, () => []);
  for (let t = 0; t < pts.length; t += 9) {
    const ax = pts[t], ay = pts[t + 1], az = pts[t + 2], bxp = pts[t + 3], byp = pts[t + 4], bzp = pts[t + 5], cxp = pts[t + 6], cyp = pts[t + 7], czp = pts[t + 8];
    const det = (bzp - czp) * (ax - cxp) + (cxp - bxp) * (az - czp);
    if (Math.abs(det) < 1e-12) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bxp, cxp) - bx0) / cell - 0.5)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bxp, cxp) - bx0) / cell - 0.5));
    const k0 = Math.max(0, Math.ceil((Math.min(az, bzp, czp) - bz0) / cell - 0.5)), k1 = Math.min(nz - 1, Math.floor((Math.max(az, bzp, czp) - bz0) / cell - 0.5));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const px = bx0 + (i + 0.5) * cell, pz = bz0 + (k + 0.5) * cell;
      const l1 = ((bzp - czp) * (px - cxp) + (cxp - bxp) * (pz - czp)) / det;
      const l2 = ((czp - az) * (px - cxp) + (ax - cxp) * (pz - czp)) / det;
      const l3 = 1 - l1 - l2;
      if (l1 < 0 || l2 < 0 || l3 < 0) continue;
      crossings[k * nx + i].push(l1 * ay + l2 * byp + l3 * cyp);
    }
  }
  for (let c = 0; c < nx * nz; c++) {
    const ys = crossings[c].sort((a, b) => a - b).filter((y, i, a) => i === 0 || y - a[i - 1] > 1e-5);
    if (ys.length < 2 || ys.length % 2) continue;
    for (let p = 0; p < ys.length; p += 2) {
      const b0 = Math.max(0, Math.floor((ys[p] / yMax) * BINS)), b1 = Math.min(BINS - 1, Math.floor((ys[p + 1] / yMax) * BINS));
      for (let b = b0; b <= b1; b++) mask[c * words + (b >> 5)] |= 1 << (b & 31);
    }
  }
  const gapBins = Math.max(1, Math.ceil((CLEARANCE / H / yMax) * BINS));
  const data = new Uint8Array(nx * nz * 3);
  let solid = 0;
  for (let c = 0; c < nx * nz; c++) {
    const has = (b) => (mask[c * words + (b >> 5)] >>> (b & 31)) & 1;
    let top = -1;
    for (let b = BINS - 1; b >= 0; b--) if (has(b)) { top = b; break; }
    if (top < 0) { data[c * 3] = 0; data[c * 3 + 1] = 255; data[c * 3 + 2] = 0; continue; }
    solid++;
    // The ground part: occupied bins from the floor up, allowing gaps shorter than the clearance.
    let low = -1, b = 0, gap = 0;
    const groundBins = Math.max(1, Math.ceil((0.35 / H / yMax) * BINS));
    let started = false;
    for (b = 0; b < groundBins; b++) if (has(b)) { started = true; break; }
    let bottom = 255;
    if (started) {
      for (b = 0; b < BINS; b++) {
        if (has(b)) { low = b; gap = 0; } else if (++gap >= gapBins) break;
      }
      for (let k = low + 1; k < BINS; k++) if (has(k)) { bottom = k; break; }
    } else {
      for (let k = 0; k < BINS; k++) if (has(k)) { bottom = k; break; }
    }
    data[c * 3] = low + 1;
    data[c * 3 + 1] = bottom;
    data[c * 3 + 2] = top + 1;
  }
  // Closed buildings: any walk-under space their walls enclose (the hollow inside of a shell) is solid, so no one
  // wanders into a see-through interior. Walls are thickened by a cell for the test so door-sized gaps stay shut.
  if (CLOSED.has(id)) {
    const wall = new Uint8Array(nx * nz);
    for (let c = 0; c < nx * nz; c++) if (data[c * 3] > 0 && data[c * 3 + 1] === 255) wall[c] = 1;
    const thick = new Uint8Array(nx * nz);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      let w = 0;
      for (let dk = -1; dk <= 1 && !w; dk++) for (let di = -1; di <= 1 && !w; di++) { const kk = k + dk, ii = i + di; if (kk >= 0 && ii >= 0 && kk < nz && ii < nx && wall[kk * nx + ii]) w = 1; }
      thick[k * nx + i] = w;
    }
    const outside = new Uint8Array(nx * nz);
    const queue = [];
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) if ((k === 0 || i === 0 || k === nz - 1 || i === nx - 1) && !thick[k * nx + i]) { outside[k * nx + i] = 1; queue.push(k * nx + i); }
    while (queue.length) {
      const c = queue.pop(), k = Math.floor(c / nx), i = c % nx;
      for (const [dk, di] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const kk = k + dk, ii = i + di;
        if (kk < 0 || ii < 0 || kk >= nz || ii >= nx) continue;
        const n = kk * nx + ii;
        if (!outside[n] && !thick[n]) { outside[n] = 1; queue.push(n); }
      }
    }
    for (let c = 0; c < nx * nz; c++) if (!outside[c] && data[c * 3 + 2] > 0 && data[c * 3 + 1] !== 255) { data[c * 3] = data[c * 3 + 2]; data[c * 3 + 1] = 255; }
  }
  // Trunk radius for trees: how far the bottom 6% of the model reaches from its centre.
  let trunk = 0;
  for (let i = 0; i < pts.length; i += 3) if (pts[i + 1] < 0.06) trunk = Math.max(trunk, Math.hypot(pts[i], pts[i + 2]));
  return { minX: +bx0.toFixed(5), minZ: +bz0.toFixed(5), cell: +cell.toFixed(6), nx, nz, yMax: +yMax.toFixed(5), trunk: +trunk.toFixed(4), solid, data: Buffer.from(data).toString('base64') };
}

const out = {};
const ids = Object.keys(MODELS).filter((id) => !SKIP.has(id) && existsSync(`public/models/${MODELS[id].file}`));
for (const id of ids) {
  const raw = await trianglesOf(`public/models/${MODELS[id].file}`);
  if (!raw) continue;
  out[id] = bake(id, MODELS[id], raw);
  console.log(`${id.padEnd(20)} ${out[id].nx}x${out[id].nz} cells, ${out[id].solid} solid, trunk ${(out[id].trunk * MODELS[id].height).toFixed(2)} m`);
  if (INSIDE[id]) {
    out[`${id}:inside`] = bakeInside(MODELS[id], raw, INSIDE[id]);
    console.log(`${(id + ':inside').padEnd(20)} ${out[`${id}:inside`].nx}x${out[`${id}:inside`].nz} cells, ${out[`${id}:inside`].solid} with a surface`);
  }
}
const present = Object.keys(MODELS).filter((id) => existsSync(`public/models/${MODELS[id].file}`));
const body = Object.entries(out).map(([id, g]) => `  '${id}': { h: ${MODELS[id.split(':')[0]].height}, minX: ${g.minX}, minZ: ${g.minZ}, cell: ${g.cell}, nx: ${g.nx}, nz: ${g.nz}, yMax: ${g.yMax}, trunk: ${g.trunk}, data: '${g.data}' },`).join('\n');
writeFileSync('src/data/colliderGrids.ts', `/* eslint-disable */
// Generated by scripts/collider-grids.mjs from public/models and src/data/models.ts. Do not edit by hand:
// after adding a model or changing a registry height, run \`npm run colliders\`.
/** Bins of a cell level over the model's height (see scripts/collider-grids.mjs). */
export const GRID_BINS = ${BINS};
export interface ColliderGrid {
  /** Registry height the grid was baked for (clearance gaps depend on it). */
  h: number;
  minX: number; minZ: number; cell: number; nx: number; nz: number; yMax: number;
  /** Trunk radius for trees, in model heights. */
  trunk: number;
  /** base64 of [low, bottom, top] per cell, row-major (z rows of x cells). */
  data: string;
}
/** Registry ids whose GLB is in public/models (anything else renders nothing and collides with nothing). */
export const PRESENT_MODELS: ReadonlySet<string> = new Set(${JSON.stringify(present)});
export const COLLIDER_GRIDS: Record<string, ColliderGrid> = {
${body}
};
`);
console.log(`wrote ${Object.keys(out).length} grids → src/data/colliderGrids.ts`);
