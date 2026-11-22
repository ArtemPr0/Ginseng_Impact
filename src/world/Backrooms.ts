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
/** Cells built past each edge: 32 m, deep in the fog (0.055: 95 % opaque there), so the seam and the end never show. */
const GHOST = 4;
/** The slanted room's walls lean this far (radians); their colliders are widened by the lean (LEAN_PAD). */
const SLANT = 0.1;
const LEAN_PAD = Math.sin(SLANT) * 3.5;

/** Where the halls' cell `c` is (its middle, world). */
export function hallsCell(c: Cell): { x: number; z: number } {
  return { x: HALLS_CORNER.x + (c[0] + 0.5) * CELL, z: HALLS_CORNER.z + (c[1] + 0.5) * CELL };
}

/** The shift that carries (x, z) (world) back onto the halls across their seam ([0, 0] when it has not crossed one). */
export function hallsWrap(x: number, z: number): [number, number] {
  return wrapShift(x - HALLS_CORNER.x, z - HALLS_CORNER.z);
}

/** True inside the halls' built square (the realm, ghost cells included). */
export function inHalls(x: number, z: number): boolean {
  const pad = GHOST * CELL;
  return x > HALLS_CORNER.x - pad && x < HALLS_CORNER.x + SPAN + pad && z > HALLS_CORNER.z - pad && z < HALLS_CORNER.z + SPAN + pad;
}

interface Body { pos: { x: number; z: number } }

/** The hero crossed the seam from `from` by (sx, sz): whatever was within `near` of them (a shade at their heels, a
 * companion) crosses with them, so the chase and the company carry on across it. */
export function carryAcross(from: { x: number; z: number }, sx: number, sz: number, bodies: Iterable<Body>, near = 14): void {
  for (const b of bodies) if (Math.hypot(b.pos.x - from.x, b.pos.z - from.z) < near) { b.pos.x += sx; b.pos.z += sz; }
}

/** How far past the seam a body may be before it is carried back round: more than carryAcross's reach, so a shade
 * carried over a step behind the hero is not thrown straight back. */
const WANDER = 16;

/** Every body in the halls that has wandered well over the seam on its own is carried back round, like the hero. */
export function keepOnHalls(bodies: Iterable<Body>): void {
  for (const b of bodies) {
    if (!inHalls(b.pos.x, b.pos.z)) continue;
    const x = b.pos.x - HALLS_CORNER.x, z = b.pos.z - HALLS_CORNER.z;
    if (x < -WANDER) b.pos.x += SPAN; else if (x >= SPAN + WANDER) b.pos.x -= SPAN;
    if (z < -WANDER) b.pos.z += SPAN; else if (z >= SPAN + WANDER) b.pos.z -= SPAN;
  }
}

/** How bright a ceiling panel glows (the playtest of 2026-11-22: at 1.4 they were blinding). */
const PANEL_GLOW = 0.5;

/**
 * The way down, on the island: the castle's own arch in its rock, beside the terrace hoard, where F enters the Halls
 * (no door model since the playtest of 2026-11-22: the arch already reads as the entrance). It stands at the foot of
 * the ledge and faces back out along it.
 */
export const HALLS_DOOR = { x: -81.66, z: 0.34, yaw: Math.PI / 4 } as const;

/**
 * Where F enters the Halls: on the arch's own threshold, up its three steps 2.6 m back into the rock (the playtest of
 * 2026-11-22: "make the clickbox for F closer to the actual door"; it was at the steps' foot, beside the hoard).
 */
export function hallsPrompt(): { x: number; z: number } {
  const back = 2.6;
  return { x: HALLS_DOOR.x - Math.sin(HALLS_DOOR.yaw) * back, z: HALLS_DOOR.z - Math.cos(HALLS_DOOR.yaw) * back };
}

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
  const flickers: Placement[] = [];
  const solid: Footprint[] = [];
  for (let i = lo; i < hi; i++) for (let j = lo; j < hi; j++) {
    const cx = HALLS_CORNER.x + i * CELL, cz = HALLS_CORNER.z + j * CELL;
    // A wall on its east side (x = cx + CELL, along z), and on its south (z = cz + CELL, along x): two panels each.
    const lean = is('slanted', i, j) || is('slanted', i + 1, j);
    if (m.east[mod(i)][mod(j)]) {
      for (const k of [0.25, 0.75]) (lean ? slanted : walls).push({ x: cx + CELL, y, z: cz + k * CELL, yaw: Math.PI / 2, scale: 1, pitch: lean ? SLANT : 0 });
      solid.push({ kind: 'box', x: cx + CELL, z: cz + CELL / 2, hw: 0.15 + (lean ? LEAN_PAD : 0), hd: CELL / 2 + 0.1, top: y + HALLS_HEIGHT + 0.3 });
    }
    const leanS = is('slanted', i, j) || is('slanted', i, j + 1);
    if (m.south[mod(i)][mod(j)]) {
      for (const k of [0.25, 0.75]) (leanS ? slanted : walls).push({ x: cx + k * CELL, y, z: cz + CELL, yaw: 0, scale: 1, pitch: leanS ? SLANT : 0 });
      solid.push({ kind: 'box', x: cx + CELL / 2, z: cz + CELL, hw: CELL / 2 + 0.1, hd: 0.15 + (leanS ? LEAN_PAD : 0), top: y + HALLS_HEIGHT + 0.3 });
    }
    // A panel of light over the middle of each cell (none in the dark room); the store gets two. One in eleven is the
    // old tube that stutters.
    if (!is('dark', i, j)) {
      const n = is('store', i, j) ? [-1.8, 1.8] : [0];
      const set = (mod(i) * 7 + mod(j) * 3) % 11 === 0 ? flickers : lights;
      for (const d of n) set.push({ x: cx + CELL / 2 + d, y: y + HALLS_HEIGHT - 0.04, z: cz + CELL / 2 - 0.65, yaw: 0, scale: 1, pitch: Math.PI / 2 });
    }
  }
  // (Meshy's paper comes metallic: without a sky to reflect it reads black. Matte, a touch brighter.)
  const paper = (mat: MeshStandardMaterial) => { mat.metalness = 0; mat.roughness = 0.92; mat.color.multiplyScalar(1.25); };
  api.flora('halls-wall', walls, { shadows: false, patch: paper });
  api.flora('halls-wall', slanted, { shadows: false, patch: paper });
  // The outer edges, closed all round (far in the fog: nothing is seen through them, nothing walks out of them).
  for (let k = lo; k < hi; k++) {
    for (const kk of [0.25, 0.75]) {
      for (const ex of [x0, x0 + size]) walls.push({ x: ex, y, z: HALLS_CORNER.z + (k + kk) * CELL, yaw: Math.PI / 2, scale: 1 });
      for (const ez of [z0, z0 + size]) walls.push({ x: HALLS_CORNER.x + (k + kk) * CELL, y, z: ez, yaw: 0, scale: 1 });
    }
  }
  for (const ex of [x0, x0 + size]) solid.push({ kind: 'box', x: ex, z: z0 + size / 2, hw: 0.15, hd: size / 2, top: y + HALLS_HEIGHT + 0.3 });
  for (const ez of [z0, z0 + size]) solid.push({ kind: 'box', x: x0 + size / 2, z: ez, hw: size / 2, hd: 0.15, top: y + HALLS_HEIGHT + 0.3 });
  api.place({ object: new Group(), footprints: solid });
  // The panels glow cold cyan. The old tubes (a set of their own) stutter now and then: a double dip every few
  // seconds, never a strobe (two short dips, well under three a second).
  const glowOn = (mat: MeshStandardMaterial) => { mat.emissive.set(0x9ad8ff); mat.emissiveIntensity = PANEL_GLOW; mat.toneMapped = true; };
  api.flora('halls-light', lights, { shadows: false, patch: glowOn });
  const old: MeshStandardMaterial[] = [];
  api.flora('halls-light', flickers, { shadows: false, patch: (mat) => { glowOn(mat); old.push(mat); } });
  let t = 0, next = 3;
  api.vfx({ group: new Group(), update: (dt) => {
    t += dt;
    if (t > next + 0.6) next = t + 4 + Math.random() * 6;
    const k = t - next;
    const dip = (k >= 0 && k < 0.1) || (k >= 0.4 && k < 0.5);
    for (const mat of old) mat.emissiveIntensity = dip ? PANEL_GLOW * 0.25 : PANEL_GLOW;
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
      out.push({ pos: new Vector3(p.x, y, dz + 0.8), range: 2.2, zone: HALLS.id, label: () => 'Leave the Endless Halls', act: () => { const ox = HALLS_DOOR.x + Math.sin(HALLS_DOOR.yaw) * 2, oz = HALLS_DOOR.z + Math.cos(HALLS_DOOR.yaw) * 2; teleport(ox, groundAt(ox, oz), oz, HALLS_DOOR.yaw); } });
    }
  }
  api.realm(null);

  // On the island: the castle's own arch in the rock is the way in (the playtest of 2026-11-22: no extra door on it).
  const at = hallsPrompt();
  const entry = hallsCell(m.special.entry);
  out.push({ pos: new Vector3(at.x, groundAt(at.x, at.z), at.z), range: 2.2, zone: null, label: () => 'Enter the Endless Halls', act: () => teleport(entry.x, y, entry.z, 0, HALLS.name) });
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
