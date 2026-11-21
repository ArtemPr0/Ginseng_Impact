import { Group, type MeshStandardMaterial, PointLight, Vector3 } from 'three';
import { HALLS } from '../data/world';
import { MODELS } from '../data/models';
import { arrowSign, carpet, ceiling as ceilingPlane, words } from '../render/HallsSurfaces';
import type { Footprint } from './Colliders';
import { CELL, HALLS_SEED, maze, N, type Cell, type Special, wrapShift } from './BackroomsMaze';
import type { Interactable, Teleport } from './Interact';
import { modelLandmark } from './ModelLandmark';
import type { Placement } from './Flora';
import type { RealmApi } from './Realms';
import { poolWater, waterRibbon } from './Water';

/**
 * The Endless Halls under the island castle (round 2 of the co-op playtest, 2026-11-21: "a random labyrinth that makes
 * no sense geometrically ... exactly how the backrooms concept is ... keep it in the style and vibe of the game").
 * Damp office halls in faded cobalt chevron wallpaper under humming cyan panels, built from a fixed seed (the same on
 * every screen) on a grid that wraps round: walk on and on and you are back where you were, with no wall to say so
 * (main.ts carries the hero and the camera across the seam: HALLS_WRAP). Past each edge the halls are built on for
 * GHOST cells, so the seam is never seen. The user's seven reference rooms are cells in it.
 */
export const HALLS_MAZE = maze(HALLS_SEED);
const SPAN = N * CELL;
export const HALLS_CORNER = { x: HALLS.x - SPAN / 2, z: HALLS.z - SPAN / 2 } as const;
/** The ceiling (the wall panels' height). */
export const HALLS_HEIGHT = MODELS['halls-wall'].height;
const GHOST = 2;
/** The slanted room's walls lean this far (radians). */
const SLANT = 0.2;

/** Where the halls' cell `c` is (its middle, world). */
export function hallsCell(c: Cell): { x: number; z: number } {
  return { x: HALLS_CORNER.x + (c[0] + 0.5) * CELL, z: HALLS_CORNER.z + (c[1] + 0.5) * CELL };
}

/** The shift that carries (x, z) (world) back onto the halls across their seam ([0, 0] when it has not crossed one). */
export function hallsWrap(x: number, z: number): [number, number] {
  return wrapShift(x - HALLS_CORNER.x, z - HALLS_CORNER.z);
}

/**
 * The way down, on the island: an arched door set in the castle's rock, beside the terrace hoard (the rock face rises
 * 4.5 m along the line from the hoard to the castle, measured headless: the door stands at the foot of its ledge and
 * faces back out along it).
 */
export const HALLS_DOOR = { x: -81.66, z: 0.34, yaw: Math.PI / 4 } as const;

export function buildHalls(api: RealmApi, teleport: Teleport, groundAt: (x: number, z: number) => number,
  ceiling: (x0: number, z0: number, x1: number, z1: number, y: number) => void): Interactable[] {
  const m = HALLS_MAZE;
  const y = HALLS.y;
  api.realm(HALLS.id);
  const lo = -GHOST, hi = N + GHOST;
  const x0 = HALLS_CORNER.x + lo * CELL, z0 = HALLS_CORNER.z + lo * CELL, size = (hi - lo) * CELL;
  api.place({ object: wrap(carpet(x0, z0, size, y + 0.01)), footprints: [{ kind: 'box', x: x0 + size / 2, z: z0 + size / 2, hw: size / 2, hd: size / 2, top: y }] });
  api.place({ object: wrap(ceilingPlane(x0, z0, size, y + HALLS_HEIGHT)), footprints: [] });
  // The ceiling stops jumps, flight and the camera; the walls run up into it, so nothing climbs over them.
  ceiling(x0, z0, x0 + size, z0 + size, y + HALLS_HEIGHT);

  const is = (k: Special, i: number, j: number) => m.special[k][0] === mod(i) && m.special[k][1] === mod(j);
  const walls: Placement[] = [];
  const slanted: Placement[] = [];
  const lights: Placement[] = [];
  const solid: Footprint[] = [];
  for (let i = lo; i < hi; i++) for (let j = lo; j < hi; j++) {
    const cx = HALLS_CORNER.x + i * CELL, cz = HALLS_CORNER.z + j * CELL;
    // A wall on its east side (x = cx + CELL, along z), and on its south (z = cz + CELL, along x): two panels each.
    const lean = is('slanted', i, j) || is('slanted', i + 1, j);
    if (m.east[mod(i)][mod(j)]) {
      for (const k of [0.25, 0.75]) (lean ? slanted : walls).push({ x: cx + CELL, y, z: cz + k * CELL, yaw: Math.PI / 2, scale: 1, pitch: lean ? SLANT : 0 });
      solid.push({ kind: 'box', x: cx + CELL, z: cz + CELL / 2, hw: 0.15, hd: CELL / 2 + 0.1, top: y + HALLS_HEIGHT + 0.3 });
    }
    const leanS = is('slanted', i, j) || is('slanted', i, j + 1);
    if (m.south[mod(i)][mod(j)]) {
      for (const k of [0.25, 0.75]) (leanS ? slanted : walls).push({ x: cx + k * CELL, y, z: cz + CELL, yaw: 0, scale: 1, pitch: leanS ? SLANT : 0 });
      solid.push({ kind: 'box', x: cx + CELL / 2, z: cz + CELL, hw: CELL / 2 + 0.1, hd: 0.15, top: y + HALLS_HEIGHT + 0.3 });
    }
    // A panel of light over the middle of each cell (none in the dark room); the store gets two.
    if (!is('dark', i, j)) {
      const n = is('store', i, j) ? [-1.8, 1.8] : [0];
      for (const d of n) lights.push({ x: cx + CELL / 2 + d, y: y + HALLS_HEIGHT - 0.04, z: cz + CELL / 2 - 0.65, yaw: 0, scale: 1, pitch: Math.PI / 2 });
    }
  }
  // (Meshy's paper comes metallic: without a sky to reflect it reads black. Matte, a touch brighter.)
  const paper = (mat: MeshStandardMaterial) => { mat.metalness = 0; mat.roughness = 0.92; mat.color.multiplyScalar(1.25); };
  api.flora('halls-wall', walls, { shadows: false, patch: paper });
  api.flora('halls-wall', slanted, { shadows: false, patch: paper });
  api.place({ object: new Group(), footprints: solid });
  // The panels glow cold cyan, and now and then one of them stutters.
  let panel: MeshStandardMaterial | null = null;
  api.flora('halls-light', lights, { shadows: false, patch: (mat) => { mat.emissive.set(0xb8f0ff); mat.emissiveIntensity = 1.4; mat.toneMapped = true; panel = mat; } });
  let t = 0;
  api.vfx({ group: new Group(), update: (dt) => {
    t += dt;
    if (!panel) return;
    const p = panel as MeshStandardMaterial;
    const stutter = Math.sin(t * 37) > 0.97 || (Math.sin(t * 0.7) > 0.995);
    p.emissiveIntensity = stutter ? 0.5 : 1.35 + Math.sin(t * 50) * 0.04;
  } });

  // The seven rooms, in their cell and in each copy of it past an edge.
  const out: Interactable[] = [];
  for (const [di, dj] of copies()) {
    const at = (k: Special) => { const c = m.special[k]; return { i: c[0] + di * N, j: c[1] + dj * N }; };
    const mid = (k: Special) => { const a = at(k); return { x: HALLS_CORNER.x + (a.i + 0.5) * CELL, z: HALLS_CORNER.z + (a.j + 0.5) * CELL }; };
    const inside = (k: Special) => { const a = at(k); return a.i >= lo && a.i < hi && a.j >= lo && a.j < hi; };
    // The pool room: the carpet gives way to a still pool of glowing teal water.
    if (inside('pool')) { const p = mid('pool'); api.place(poolWater(p.x, p.z, 3.4, y + 0.06)); }
    // The flooded corridor: ankle-deep water running the cell's length, the panels shining in it.
    if (inside('flooded')) {
      const p = mid('flooded');
      api.place(waterRibbon([[p.x, p.z - CELL / 2, y + 0.05], [p.x, p.z + CELL / 2, y + 0.05]], CELL / 2 - 0.3, [0x061a50, 0x2c78c8, 0xc8e8ff], 0.3));
    }
    // The dark room: no light, only an arrow glowing on the floor, pointing the way out.
    if (inside('dark')) {
      const p = mid('dark');
      const a = arrowSign();
      a.rotation.set(-Math.PI / 2, 0, -Math.atan2(m.arrow[1], m.arrow[0]));
      a.position.set(p.x, y + 0.03, p.z);
      api.place({ object: wrap(a), footprints: [] });
    }
    // Graffiti and a stop sign standing in the middle of an office.
    if (inside('graffiti')) {
      const p = mid('graffiti');
      api.place(modelLandmark('halls-stop', p.x + 1.2, p.z - 0.8, y, { yaw: 0.6, collider: 'manual', footprints: [{ kind: 'cyl', x: p.x + 1.2, z: p.z - 0.8, r: 0.15, top: y + 2.4 }] }));
      const g = words('NO WAY OUT', '#ff3a8a', 3.6, false, 'bold 70px "Comic Sans MS", Impact, sans-serif');
      // (On its back wall, facing in: the room's one way in is its north side.)
      g.position.set(p.x, y + 1.6, p.z + CELL / 2 - 0.2);
      g.rotation.y = Math.PI;
      api.place({ object: wrap(g), footprints: [] });
      const g2 = words('KEEP WALKING', '#5affd8', 3, false, 'italic bold 60px Impact, sans-serif');
      g2.position.set(p.x - CELL / 2 + 0.2, y + 1.2, p.z);
      g2.rotation.y = Math.PI / 2;
      api.place({ object: wrap(g2), footprints: [] });
    }
    // The empty store: rows of bare shelves, and over them the sign.
    if (inside('store')) {
      const p = mid('store');
      for (const [dx, dz] of [[-2.2, -1.6], [0, -1.6], [2.2, -1.6], [-2.2, 1.6], [0, 1.6], [2.2, 1.6]] as const) {
        api.place(modelLandmark('halls-shelf', p.x + dx, p.z + dz, y, { collider: 'manual', footprints: [{ kind: 'box', x: p.x + dx, z: p.z + dz, hw: 1.05, hd: 0.45, top: y + 2.1 }] }));
      }
      // (Hung from the ceiling over the store's north way in: its top meets the tiles.)
      const s = words('THE END IS NEAR', '#ffd25a', 4.6, true);
      s.position.set(p.x, y + HALLS_HEIGHT - 0.58, p.z - CELL / 2 + 0.25);
      api.place({ object: wrap(s), footprints: [] });
    }
    // The way out: a door under a green EXIT sign, against the cell's north side.
    if (inside('exit')) {
      const p = mid('exit');
      const dz = p.z - CELL / 2 + 0.3;
      api.place(modelLandmark('halls-exit', p.x, dz, y, { collider: 'manual', footprints: [{ kind: 'box', x: p.x, z: dz, hw: 0.6, hd: 0.15, top: y + 2.7 }] }));
      const glow = new PointLight(0x5aff8a, 6, 7, 1.6);
      glow.position.set(p.x, y + 2.5, dz + 0.6);
      api.group.add(glow);
      out.push({ pos: new Vector3(p.x, y, dz + 0.8), range: 2.2, zone: HALLS.id, label: () => 'Leave the Endless Halls', act: () => teleport(HALLS_DOOR.x + Math.sin(HALLS_DOOR.yaw) * 2, groundAt(HALLS_DOOR.x, HALLS_DOOR.z), HALLS_DOOR.z + Math.cos(HALLS_DOOR.yaw) * 2, HALLS_DOOR.yaw) });
    }
  }
  api.realm(null);

  // On the island: the door in the castle's rock.
  const D = HALLS_DOOR;
  const dy = groundAt(D.x, D.z);
  api.place(modelLandmark('treehouse-door', D.x, D.z, dy, { yaw: D.yaw, collider: 'none', scale: 3 / MODELS['treehouse-door'].height }));
  // The halls' cold panel light leaks out under it.
  const leak = new PointLight(0x9ae8ff, 3, 5, 1.8);
  leak.position.set(D.x + Math.sin(D.yaw) * 0.7, dy + 0.4, D.z + Math.cos(D.yaw) * 0.7);
  api.group.add(leak);
  const entry = hallsCell(m.special.entry);
  out.push({ pos: new Vector3(D.x + Math.sin(D.yaw) * 0.6, dy, D.z + Math.cos(D.yaw) * 0.6), range: 1.9, zone: null, label: () => 'Enter the Endless Halls', act: () => teleport(entry.x, y, entry.z, 0, HALLS.name) });
  return out;
}

const mod = (a: number) => ((a % N) + N) % N;

/** The offsets (in whole halls) of a room and its copies past each edge. */
function copies(): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const di of [-1, 0, 1]) for (const dj of [-1, 0, 1]) out.push([di, dj]);
  return out;
}

function wrap(o: import('three').Object3D): Group {
  const g = new Group();
  g.add(o);
  return g;
}
