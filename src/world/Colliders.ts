import type { WorldQuery } from '../player/CharacterController';
import { COLLIDER_GRIDS, GRID_BINS } from '../data/colliderGrids';
import { MODELS } from '../data/models';

/** Head room a character needs to pass under an overhang (arch vault, bridge deck, floating rock). */
export const CLEARANCE = 1.9;

/**
 * A footprint raises the collision height field (walkable top, climbable sides).
 * `bottom` (box/cyl) marks an overhead shape: a character whose feet are low enough walks underneath.
 * A `grid` is a baked model collider (scripts/collider-grids.mjs): per cell a ground part, an overhead part and a top.
 */
export type Footprint =
  | { kind: 'box'; x: number; z: number; hw: number; hd: number; top: number; rotY?: number; bottom?: number; /** A resting piece of rubble's collider (Breakables). */ rubble?: boolean }
  | { kind: 'cyl'; x: number; z: number; r: number; top: number; bottom?: number; walk?: boolean }
  | GridFootprint;

export interface GridFootprint {
  kind: 'grid';
  /** Model id, for debugging. */
  id: string;
  x: number; z: number;
  /** Rotation about y of the placed model (its root's rotation.y). */
  rotY: number;
  /** Where the model's feet are. */
  base: number;
  /** Cell grid in metres, in the model's local frame. */
  minX: number; minZ: number; cell: number; nx: number; nz: number;
  /** Metres per height bin. */
  unit: number;
  /** [low, bottom, top] per cell (see colliderGrids.ts). */
  data: Uint8Array;
  /** Bounding radius around (x, z). */
  r: number;
  /** Highest point. */
  top: number;
}

const decoded = new Map<string, Uint8Array>();

function decode(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** True when model `id` has a baked collider (its file exists and is static). */
export function hasGrid(id: string): boolean {
  return id in COLLIDER_GRIDS;
}

/**
 * Zeroes grid cells within `radius` metres of world (wx, wz) so a doorway stays walkable through an otherwise
 * solid baked shell (the Moon Wyrm tower's cave mouth).
 */
export function carveGridOpening(f: GridFootprint, wx: number, wz: number, radius: number): GridFootprint {
  const data = new Uint8Array(f.data);
  const r2 = radius * radius;
  for (let k = 0; k < f.nz; k++) {
    for (let i = 0; i < f.nx; i++) {
      const lx = f.minX + (i + 0.5) * f.cell;
      const lz = f.minZ + (k + 0.5) * f.cell;
      const c = Math.cos(f.rotY), s = Math.sin(f.rotY);
      const gx = f.x + lx * c + lz * s;
      const gz = f.z - lx * s + lz * c;
      const dx = gx - wx, dz = gz - wz;
      if (dx * dx + dz * dz > r2) continue;
      const o = (k * f.nx + i) * 3;
      data[o] = 0;
      data[o + 1] = 255;
      data[o + 2] = 0;
    }
  }
  return { ...f, data };
}

/**
 * The baked collider of model `id` placed with its feet at (x, base, z), turned by `rotY` and scaled by `scale`
 * on top of the registry height. Null when the model has no grid (missing file, character).
 */
export function gridFootprint(id: string, x: number, base: number, z: number, rotY = 0, scale = 1): GridFootprint | null {
  const g = COLLIDER_GRIDS[id];
  if (!g) return null;
  let data = decoded.get(id);
  if (!data) decoded.set(id, (data = decode(g.data)));
  const H = (MODELS[id]?.height ?? g.h) * scale;
  const minX = g.minX * H, minZ = g.minZ * H, cell = g.cell * H;
  const maxX = minX + g.nx * cell, maxZ = minZ + g.nz * cell;
  const r = Math.max(Math.hypot(minX, minZ), Math.hypot(maxX, minZ), Math.hypot(minX, maxZ), Math.hypot(maxX, maxZ));
  return { kind: 'grid', id, x, z, rotY, base, minX, minZ, cell, nx: g.nx, nz: g.nz, unit: (g.yMax * H) / GRID_BINS, data, r, top: base + g.yMax * H };
}

/** A tree trunk: a cylinder of `trunkFraction` × height radius, topped near the crown (climbable like a trunk).
 *  Anything 3 m or taller is a tree, and no trunk is wider than a tenth of its tree: a 10 m dead tree given 0.5 (read as
 *  metres by its caller) made a 10 m-wide invisible wall the hero climbed and stood on in mid-air. */
export const MAX_TRUNK_FRACTION = 0.1;
export function trunkFootprint(id: string, x: number, base: number, z: number, scale: number, trunkFraction: number): Footprint | null {
  if (!hasGrid(id)) return null;
  const H = (MODELS[id]?.height ?? 1) * scale;
  const fraction = H >= 3 ? Math.min(trunkFraction, MAX_TRUNK_FRACTION) : trunkFraction;
  return { kind: 'cyl', x, z, r: Math.max(0.2, H * fraction), top: base + H * 0.85 };
}

/** Cell index of (x, z) in a grid footprint, or -1 outside it. */
function gridCell(f: GridFootprint, x: number, z: number): number {
  const dx = x - f.x;
  const dz = z - f.z;
  if (dx * dx + dz * dz > f.r * f.r) return -1;
  // Into the model's frame: undo the root's rotation about y.
  const c = Math.cos(f.rotY);
  const s = Math.sin(f.rotY);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const i = Math.floor((lx - f.minX) / f.cell);
  const k = Math.floor((lz - f.minZ) / f.cell);
  if (i < 0 || k < 0 || i >= f.nx || k >= f.nz) return -1;
  return k * f.nx + i;
}

export function footprintContains(f: Footprint, x: number, z: number): boolean {
  const dx = x - f.x;
  const dz = z - f.z;
  if (f.kind === 'cyl') return dx * dx + dz * dz <= f.r * f.r;
  if (f.kind === 'grid') { const c = gridCell(f, x, z); return c >= 0 && f.data[c * 3 + 2] > 0; }
  const c = Math.cos(-(f.rotY ?? 0));
  const s = Math.sin(-(f.rotY ?? 0));
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) <= f.hw && Math.abs(lz) <= f.hd;
}

/** Horizontal reach of a footprint from its centre (plantable checks, spawn checks, bucketing). */
export function footprintRadius(f: Footprint): number {
  return f.kind === 'cyl' || f.kind === 'grid' ? f.r : Math.hypot(f.hw, f.hd);
}

/**
 * The surface height a footprint offers at (x, z) to something whose feet are at `y` (undefined = the highest
 * surface). Overhead parts are skipped when the feet are far enough below them.
 */
function surfaceOf(f: Footprint, x: number, z: number, y: number | undefined): number {
  if (f.kind === 'grid') {
    const c = gridCell(f, x, z);
    if (c < 0) return -Infinity;
    const top = f.data[c * 3 + 2];
    if (top === 0) return -Infinity;
    const bottom = f.data[c * 3 + 1];
    if (y !== undefined && bottom !== 255 && y + CLEARANCE <= f.base + bottom * f.unit) {
      const low = f.data[c * 3];
      return low > 0 ? f.base + low * f.unit : -Infinity;
    }
    return f.base + top * f.unit;
  }
  if (!footprintContains(f, x, z)) return -Infinity;
  if (y !== undefined && f.bottom !== undefined && y + CLEARANCE <= f.bottom) return -Infinity;
  return f.top;
}

/**
 * The highest surface of `f` at (x, z) no higher than `below` (a grid cell's top, else its floor under an overhang), or
 * -Infinity: what a piece of rubble knocked loose inside a building stands on (heightAt's `below`).
 */
function floorOf(f: Footprint, x: number, z: number, below: number): number {
  if (f.kind === 'grid') {
    const c = gridCell(f, x, z);
    if (c < 0) return -Infinity;
    const top = f.data[c * 3 + 2];
    if (top === 0) return -Infinity;
    if (f.base + top * f.unit <= below) return f.base + top * f.unit;
    const low = f.data[c * 3];
    return low > 0 && f.base + low * f.unit <= below ? f.base + low * f.unit : -Infinity;
  }
  if (!footprintContains(f, x, z) || f.top > below) return -Infinity;
  return f.top;
}

/** Terrain height combined with landmark footprints: the single height field the controller and camera use. */
export class HeightWorld implements WorldQuery {
  readonly footprints: Footprint[] = [];
  /** Footprints bucketed into CELL-metre squares, so a query only tests the shapes near it. */
  private readonly grid = new Map<number, Footprint[]>();
  private static readonly CELL = 16;
  private static readonly NEAR_PAD = 2;

  /** Footprints that move every frame (the snail): checked everywhere, not bucketed. Mutate their x/z/rotY/top. */
  readonly moving: Footprint[] = [];

  /** Where the water is (surface height at x, z, or null): the controller swims there when it is deep enough. */
  water: ((x: number, z: number) => number | null) | null = null;

  /** Where flight's ceiling counts from over the void (a realm's floor level), or null (the ground below). */
  flyFloor: ((x: number, z: number) => number) | null = null;

  /** Springy surfaces (giant mushroom caps): landing on one within `r` of (x, z) at height `top` throws you up at `v`. */
  readonly bouncers: Array<{ x: number; z: number; r: number; top: number; v: number }> = [];

  constructor(private readonly terrain: WorldQuery) {}

  /** Upward speed for feet landing at height `y` on a springy surface at (x, z), or null. */
  bounceAt(x: number, z: number, y: number): number | null {
    for (const b of this.bouncers) if (Math.abs(y - b.top) < 0.35 && Math.hypot(x - b.x, z - b.z) < b.r) return b.v;
    return null;
  }

  waterAt(x: number, z: number): number | null {
    return this.water ? this.water(x, z) : null;
  }

  flyFloorAt(x: number, z: number): number {
    return this.flyFloor ? this.flyFloor(x, z) : this.heightAt(x, z);
  }

  /** True when (x, z) lies within `pad` (≤ 2 m) of a footprint's reach — a cheap "keep clear of buildings" test. */
  near(x: number, z: number, pad: (f: Footprint) => number): boolean {
    const list = this.grid.get(HeightWorld.key(Math.floor(x / HeightWorld.CELL), Math.floor(z / HeightWorld.CELL)));
    if (!list) return false;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      const dx = x - f.x;
      const dz = z - f.z;
      const r = pad(f);
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  private static key(cx: number, cz: number): number {
    return (cx + 32768) * 65536 + (cz + 32768);
  }

  add(...f: Footprint[]): void {
    this.footprints.push(...f);
    const C = HeightWorld.CELL;
    for (const fp of f) {
      // Registered a little wider than the shape, so `near()` finds it from any bucket within NEAR_PAD.
      const r = footprintRadius(fp) + HeightWorld.NEAR_PAD;
      for (let cx = Math.floor((fp.x - r) / C); cx <= Math.floor((fp.x + r) / C); cx++) {
        for (let cz = Math.floor((fp.z - r) / C); cz <= Math.floor((fp.z + r) / C); cz++) {
          const k = HeightWorld.key(cx, cz);
          let list = this.grid.get(k);
          if (!list) this.grid.set(k, (list = []));
          list.push(fp);
        }
      }
    }
  }

  /** Removes footprints (a model that turned out to be missing, a moved landmark). */
  remove(...f: Footprint[]): void {
    const gone = new Set(f);
    for (let i = this.footprints.length - 1; i >= 0; i--) if (gone.has(this.footprints[i])) this.footprints.splice(i, 1);
    for (const list of this.grid.values()) for (let i = list.length - 1; i >= 0; i--) if (gone.has(list[i])) list.splice(i, 1);
  }

  /** Raw terrain, ignoring every structure. */
  groundAt(x: number, z: number): number {
    return this.terrain.heightAt(x, z);
  }

  /**
   * Height of the surface under (x, z). With `y` (the feet of whoever asks) overhead shapes they fit under are
   * ignored: a character walks under an arch or a bridge, and stands on it once up there.
   */
  heightAt(x: number, z: number, y?: number, skip?: Footprint | GridFootprint, below?: number, noRubble?: boolean): number {
    let h = this.terrain.heightAt(x, z);
    const list = this.grid.get(HeightWorld.key(Math.floor(x / HeightWorld.CELL), Math.floor(z / HeightWorld.CELL)));
    if (list) for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (f.top <= h || f === skip || (noRubble && f.kind === 'box' && f.rubble)) continue;
      const s = below === undefined ? surfaceOf(f, x, z, y) : floorOf(f, x, z, below);
      if (s > h) h = s;
    }
    for (let i = 0; i < this.moving.length; i++) {
      const f = this.moving[i];
      if (f.top <= h) continue;
      const s = below === undefined ? surfaceOf(f, x, z, y) : floorOf(f, x, z, below);
      if (s > h) h = s;
    }
    return h;
  }

  /**
   * The underside of the lowest overhang above feet at `y` at (x, z) (a bridge deck, an arch vault), or Infinity:
   * flying or jumping up into a deck stops there instead of passing through it.
   */
  ceilingAt(x: number, z: number, y: number): number {
    let c = Infinity;
    const list = this.grid.get(HeightWorld.key(Math.floor(x / HeightWorld.CELL), Math.floor(z / HeightWorld.CELL)));
    if (list) for (const f of list) {
      let bottom: number | undefined;
      if (f.kind === 'grid') {
        const cell = gridCell(f, x, z);
        if (cell < 0) continue;
        const b = f.data[cell * 3 + 1];
        if (b === 255 || f.data[cell * 3 + 2] === 0) continue;
        bottom = f.base + b * f.unit;
      } else {
        if (f.bottom === undefined || !footprintContains(f, x, z)) continue;
        bottom = f.bottom;
      }
      if (bottom > y + 0.2 && bottom < c) c = bottom;
    }
    for (const [x0, z0, x1, z1, cy] of this.ceilings) if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && cy > y + 0.2 && cy < c) c = cy;
    return c;
  }

  /** Flat ceilings (x0, z0, x1, z1, y): they stop rises (ceilingAt) but are never ground (the Endless Halls). */
  private readonly ceilings: Array<[number, number, number, number, number]> = [];
  addCeiling(x0: number, z0: number, x1: number, z1: number, y: number): void {
    this.ceilings.push([x0, z0, x1, z1, y]);
  }

  /** The lowest roof (addCeiling) over (x, z), or Infinity: only rooms have roofs, never a bridge or an arch. */
  roofAt(x: number, z: number): number {
    let c = Infinity;
    for (const [x0, z0, x1, z1, cy] of this.ceilings) if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && cy < c) c = cy;
    return c;
  }

  /** True when (x, z) is inside any structure's outline (not just under its overhang). */
  onDeck(x: number, z: number, y: number): boolean {
    return this.heightAt(x, z, y) > this.terrain.heightAt(x, z) + 0.05;
  }

  /**
   * True when nothing solid stands between (ax, ay, az) and (bx, by, bz): a wall, a house or a hill in the way blocks it,
   * open ground, a step under the line and an arch or deck it passes under do not: only a shape that spans the line's
   * own height counts (asked with feet a head's room below the line). Moving bodies (the Frog God's own) never block.
   * Sampled every quarter metre, the ends' own quarter metre left out (where the bodies themselves stand).
   * For blows: a mob never hits through a wall (the playtest of 2026-11-22).
   */
  clearLine(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    // (Measured along the line itself, height too: a hero on a deck nearly overhead is still behind the deck.)
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    const n = Math.ceil(len / 0.25);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (t * len < 0.25 || (1 - t) * len < 0.25) continue;
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
      if (this.solidAt(x, z, y - CLEARANCE + 0.05) > y) return false;
    }
    return true;
  }

  /**
   * The ground a fungus walk grows from at (x, z), feet at `y`: the terrain and every shape (a room's floor over the
   * void), never the walk's own slices (cylinders marked `walk`). The playtest of 2026-11-22: measured on the bare
   * terrain, the Halls' floor was the void at -90, and the walk's cap above it pulled Wren down to -70. Only what is
   * underfoot counts (a step up at most).
   */
  groundUnder(x: number, z: number, y: number): number {
    let h = this.terrain.heightAt(x, z);
    const list = this.grid.get(HeightWorld.key(Math.floor(x / HeightWorld.CELL), Math.floor(z / HeightWorld.CELL)));
    if (list) for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (f.top <= h || (f.kind === 'cyl' && f.walk)) continue;
      const s = surfaceOf(f, x, z, y);
      // (Only what is underfoot, a step up at most: a wall it walks into is not ground to snap up onto.)
      if (s > h && s <= y + 0.6) h = s;
    }
    return h;
  }

  /** heightAt without the moving bodies: the terrain and every fixed shape, with `y` as the feet. */
  private solidAt(x: number, z: number, y: number): number {
    let h = this.terrain.heightAt(x, z);
    const list = this.grid.get(HeightWorld.key(Math.floor(x / HeightWorld.CELL), Math.floor(z / HeightWorld.CELL)));
    if (list) for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (f.top <= h) continue;
      const s = surfaceOf(f, x, z, y);
      if (s > h) h = s;
    }
    return h;
  }

  /** Whether a footprint covers (x, z); with `above`, only one whose top rises past that height (a realm's floor is not). */
  blocked(x: number, z: number, above = -Infinity): boolean {
    const list = this.grid.get(HeightWorld.key(Math.floor(x / HeightWorld.CELL), Math.floor(z / HeightWorld.CELL)));
    if (list) for (const f of list) if (f.top > above && footprintContains(f, x, z)) return true;
    for (const f of this.moving) if (f.top > above && footprintContains(f, x, z)) return true;
    return false;
  }
}
