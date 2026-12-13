/**
 * Goblin Hollow (data/world GOBLINS; vael.stry's goblin village, DfaZGEXvxZt). The reel, shot by shot:
 * - 0-3 s: crooked houses with witch-hat roofs and burning red windows under a huge purple full moon, a cobbled market
 *   square packed with green goblins, stalls, green and violet smoke;
 * - 3-6 s: a blue goblin merchant with huge glowing red eyes and a tall crooked hat holding out a swirling crystal ball,
 *   shelves of glowing potions behind him;
 * - 6-9 s: a monster-mouth hut, a fanged pink maw for a door under a crooked timber house, at the end of a path through
 *   a dark violet wood;
 * - 9-12 s: a dragon-head fountain pouring violet water into its pool, red lanterns all round, blue glowing plants.
 *
 * Here: you arrive at the square's south side by the fountain; houses ring the square, the goblins crowd it, the
 * merchant has his stall on its east side, and a path leaves its north side through the wood to the hut. North is -z.
 * Every structure is a Meshy model by id; the cinematic look stays (never the PS1 one).
 */
import { Color, Group, Vector3, type MeshStandardMaterial, type Mesh } from 'three';
import { PRESENT_MODELS } from '../data/colliderGrids';
import { GOBLINS } from '../data/world';
import { cobbleFloor, grassGround } from '../render/Floors';
import { glowSprite } from '../render/Glow';
import { mistLayers } from '../render/LeanFx';
import { patchLitWindows } from '../render/Materials';
import { purpleMoon } from '../render/PurpleMoon';
import type { ModelRig } from '../models/ModelRig';
import { cascade } from './Falls';
import type { Placement } from './Flora';
import { DRAGON_FOUNTAIN } from './LeanQuarter';
import { modelLandmark, walkerLandmark } from './ModelLandmark';
import { portal, type PortalLink } from './Portal';
import type { RealmApi } from './Realms';

const C = GOBLINS;
/** A model's yaw for facing heading `dir` (atan2(dz, dx)): Meshy models look down their local +z. */
const face = (dir: number) => Math.PI / 2 - dir;
const toward = (x: number, z: number, tx: number, tz: number) => face(Math.atan2(tz - z, tx - x));

/** The ground: half-width and half-depth of the hollow (the square, the wood round it, the hut's clearing). */
export const GOB_FLOOR = { hw: 55, hd: 75 } as const;
/** The cobbled market square at the hollow's middle (half-size). */
const SQUARE = 22;
/** Where you arrive: the square's south side, the fountain ahead of you. */
export const GOB_ARRIVAL = { x: C.x, z: C.z + 34 } as const;
/** Where the island's way in stands: a clearing in the dead wood north of the gorge (free, level, 53 m from any gate). */
export const GOB_GATE = { x: 44, z: -122 } as const;

/** The houses round the square (model, place, footprint radius; scale for the tower), every one facing the square. */
export const GOB_HOUSES: ReadonlyArray<{ id: string; x: number; z: number; r: number; scale?: number }> = [
  { id: 'purple-house', x: C.x - 22, z: C.z - 14, r: 5 },
  { id: 'drowned-house', x: C.x - 25, z: C.z + 4, r: 6 },
  { id: 'purple-house', x: C.x - 21, z: C.z + 21, r: 5 },
  { id: 'drowned-house', x: C.x + 23, z: C.z - 15, r: 6 },
  { id: 'purple-house', x: C.x + 25, z: C.z + 3, r: 5 },
  { id: 'tower', x: C.x + 23, z: C.z + 23, r: 7.5, scale: 0.42 },
  { id: 'purple-house', x: C.x - 14, z: C.z - 27, r: 5 },
  { id: 'drowned-house', x: C.x + 14, z: C.z - 27, r: 6 },
];

/** The merchant behind his crystal ball at the square's east side (3-6 s). */
export const GOB_MERCHANT = { x: C.x + 12, z: C.z + 6 } as const;
/** The dragon-head fountain on the square's south side, looking south at you as you arrive (9-12 s). */
export const GOB_FOUNTAIN = { x: C.x, z: C.z + 16, scale: 1.6 } as const;
/** The monster-mouth hut in its clearing at the end of the north path (6-9 s). */
export const GOB_HUT = { x: C.x, z: C.z - 64, r: 7 } as const;

/** The crowd on the square (0-3 s): where each goblin stands and which way it looks (the rest walk). */
export const GOB_CROWD: ReadonlyArray<{ x: number; z: number; yaw: number }> = [
  { x: C.x - 6, z: C.z - 4, yaw: 0.4 }, { x: C.x - 4.6, z: C.z - 5.2, yaw: 2.6 }, { x: C.x - 5.4, z: C.z - 2.6, yaw: -1.6 },
  { x: C.x + 4, z: C.z - 10, yaw: 1.2 }, { x: C.x + 5.4, z: C.z - 9, yaw: -2.4 },
  { x: C.x - 12, z: C.z + 8, yaw: 0 }, { x: C.x - 10.6, z: C.z + 9.2, yaw: 2.2 },
  { x: C.x + 9, z: C.z + 9, yaw: -0.8 }, { x: C.x + 8.5, z: C.z + 4, yaw: 0.9 },
  { x: C.x - 2, z: C.z + 8, yaw: 3.0 }, { x: C.x + 2.2, z: C.z - 1, yaw: -0.2 }, { x: C.x - 14, z: C.z - 6, yaw: 1.9 },
];
/** The goblins walking the square: each a loop up and back an open lane (clear of the stalls, the crowd, the fountain). */
export const GOB_WALKS: ReadonlyArray<ReadonlyArray<[number, number]>> = [
  [[-12, -19.5], [12, -19.5], [12, -18.5], [-12, -18.5], [-12, -19.5]],
  [[-8, 2], [5, 3], [5, 1.5], [-8, 0.5], [-8, 2]],
].map((loop) => loop.map(([x, z]) => [C.x + x, C.z + z] as [number, number]));

/** The path from the square's north side through the wood to the hut's maw (x, z). */
export function gobPath(): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let z = C.z - SQUARE + 2; z >= GOB_HUT.z + GOB_HUT.r + 1; z -= 3) pts.push([C.x + Math.sin((z - C.z) * 0.12) * 2.5, z]);
  return pts;
}

/** Dist from (px, pz) to the segment a-b. */
function segDist(px: number, pz: number, [ax, az]: readonly [number, number], [bx, bz]: readonly [number, number]): number {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}

/** The red lantern posts round the square and down the path: none in a house, none in a walking goblin's lane. */
export function gobLamps(): Array<{ x: number; z: number }> {
  const lamps: Array<{ x: number; z: number }> = [];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + 0.26;
    lamps.push({ x: C.x + Math.cos(a) * (SQUARE - 1.5), z: C.z + Math.sin(a) * (SQUARE - 1.5) });
  }
  gobPath().forEach(([px, pz], i) => { if (i % 3 === 1) lamps.push({ x: px + (i % 2 ? 2.4 : -2.4), z: pz }); });
  return lamps.filter((l) => !GOB_HOUSES.some((hs) => Math.hypot(hs.x - l.x, hs.z - l.z) < hs.r + 1.5)
    && !GOB_WALKS.some((loop) => loop.some((p, i) => i > 0 && segDist(l.x, l.z, loop[i - 1], p) < 1.5)));
}

/** Where the way home sets you down: in front of the island gate (it faces +x), walking out of it. */
export function gobReturn(): { x: number; z: number; yaw: number; cameraYaw: number } {
  return { x: GOB_GATE.x + 4, z: GOB_GATE.z, yaw: 0, cameraYaw: -Math.PI / 2 };
}

/** Red-lit windows on a house: its materials cloned (not every copy of the model), dark walls, windows glowing red. */
function redWindows(model: ModelRig, strength = 2.4): void {
  model.root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const mat = (m.material as MeshStandardMaterial).clone();
    mat.color.multiplyScalar(0.55);
    patchLitWindows(mat, strength, new Color(1.0, 0.16, 0.08));
    m.material = mat;
  });
}

export function buildGoblinHollow(api: RealmApi): PortalLink[] {
  const links: PortalLink[] = [];
  const y = C.y;
  const floorAt = () => y;

  // ===== The way in, on the island: a clearing in the dead wood =====
  const gx = GOB_GATE.x, gz = GOB_GATE.z, gy = api.h(gx, gz);
  api.place(portal(gx, gy + 2.6, gz, 2.2, { vertical: true, facing: 0, colors: [0x1a3a10, 0x8aff4a] }));
  links.push({ at: new Vector3(gx, gy + 1, gz), radius: 1.7, height: 3, to: { x: GOB_ARRIVAL.x, z: GOB_ARRIVAL.z, yaw: -Math.PI / 2, cameraYaw: 0 }, name: C.name });

  api.realm(C.id);
  // ===== The ground: dark grass, the cobbled square, green and violet smoke over it =====
  api.group.add(grassGround(C.x, C.z, GOB_FLOOR.hw * 2, GOB_FLOOR.hd * 2, y - 0.02));
  api.group.add(cobbleFloor(C.x, C.z, SQUARE * 2, SQUARE * 2, y, 0, 0.8));
  api.place({ object: new Group(), footprints: [{ kind: 'box', x: C.x, z: C.z, hw: GOB_FLOOR.hw, hd: GOB_FLOOR.hd, top: y }] });
  api.group.add(mistLayers(C.x, C.z, 90, 110, y + 0.4, 0x3aa04a, 0.12));
  api.group.add(mistLayers(C.x, C.z, 130, 170, y + 0.2, 0x5a26b0, 0.2));

  // ===== The houses round the square, windows burning red (0-3 s) =====
  for (const hs of GOB_HOUSES) {
    api.place(modelLandmark(hs.id, hs.x, hs.z, y, { scale: hs.scale ?? 1, yaw: toward(hs.x, hs.z, C.x, C.z), onLoad: (m) => redWindows(m) }));
  }

  // ===== Lanterns: red, on posts round the square and down the path =====
  const lamps: Placement[] = gobLamps().map((l) => ({ x: l.x, y, z: l.z, yaw: 0, scale: 1 }));
  const path = gobPath();
  api.flora('lantern-post', lamps);
  for (const l of lamps) api.place({ object: new Group(), footprints: [{ kind: 'cyl', x: l.x, z: l.z, r: 0.2, top: y + 2.5 }] });

  // ===== The market: stalls, the crowd, the walkers =====
  for (const [sx, sz] of [[-9, -10], [6, -15], [-15, 2]] as const) {
    api.place(modelLandmark('market-stall', C.x + sx, C.z + sz, y, { yaw: toward(C.x + sx, C.z + sz, C.x, C.z) }));
  }
  for (const g of GOB_CROWD) {
    api.place(modelLandmark('goblin', g.x, g.z, y, { clip: 'idle', yaw: g.yaw, collider: 'manual', footprints: [{ kind: 'cyl', x: g.x, z: g.z, r: 0.35, top: y + 1.1 }] }));
  }
  GOB_WALKS.forEach((loop, i) => api.place(walkerLandmark('goblin', loop.map((p) => [p[0], p[1]] as [number, number]), 1.1 + i * 0.15, floorAt)));

  // ===== The merchant's stall (3-6 s): his swirling crystal ball, potion shelves behind him =====
  const M = GOB_MERCHANT;
  api.place(modelLandmark('market-stall', M.x + 2.6, M.z, y, { yaw: face(Math.PI) }));
  // (The ball on its stand just in front of him, at his chest: the reel's ball held out at you.)
  api.place(modelLandmark('crystal-ball', M.x - 0.75, M.z, y, { scale: 1.4, collider: 'manual', footprints: [{ kind: 'cyl', x: M.x - 0.75, z: M.z, r: 0.22, top: y + 0.7 }] }));
  const ball = glowSprite(0xb04aff, 1.2, 0.75);
  ball.position.set(M.x - 0.75, y + 0.58, M.z);
  api.group.add(ball);

  // ===== The dragon-head fountain (9-12 s): violet water from its jaws into its basin, blue glowing plants round it =====
  const F = GOB_FOUNTAIN, D = DRAGON_FOUNTAIN, k = F.scale;
  // (Its baked grid, scaled: solid up its neck and head, as in the Lean Quarter.)
  api.place(modelLandmark('dragon-fountain', F.x, F.z, y, { scale: k, yaw: face(Math.PI / 2) }));
  if (PRESENT_MODELS.has('dragon-fountain')) {
    api.place(cascade({ x: F.x, z: F.z + D.jaw.z * k, top: y + D.jaw.y * k, height: (D.jaw.y - D.basin.y) * k, width: 0.6, yaw: 0, curve: 0.2, color: new Color(0x9a5aff), foot: false }));
  }
  const pool = glowSprite(0x9a5aff, 4.2 * k, 0.5);
  pool.position.set(F.x, y + D.basin.y * k, F.z + D.basin.z * k);
  api.group.add(pool);
  const plants: Placement[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    plants.push({ x: F.x + Math.cos(a) * (4.6 * k * 0.8 + api.rnd()), y, z: F.z + Math.sin(a) * (4.6 * k * 0.8 + api.rnd()), yaw: api.rnd() * 6, scale: 0.35 + api.rnd() * 0.35 });
  }
  api.flora('purple-crystal', plants.filter((p) => Math.hypot(p.x - GOB_ARRIVAL.x, p.z - GOB_ARRIVAL.z) > 4), {
    patch: (m) => { m.color.set(0x7ad8ff); m.emissive?.set(0x2a8aff); m.emissiveIntensity = 0.8; },
  });

  // ===== The wood and the path to the monster-mouth hut (6-9 s) =====
  // The hut gapes down the path at you (its maw is the file's +z); the red light inside its throat lights the fangs, since
  // the moon is behind it from the path.
  api.place(modelLandmark('monster-hut', GOB_HUT.x, GOB_HUT.z, y, { yaw: face(Math.PI / 2) }));
  const maw = glowSprite(0xff2a1a, 7, 0.55);
  maw.position.set(GOB_HUT.x, y + 1.8, GOB_HUT.z + 3.6);
  api.group.add(maw);
  // The way back: a green-lit gate beside where you arrive (no pine on it).
  const back = { x: C.x - 9, z: C.z + 38 };
  const trees: Placement[] = [];
  for (let i = 0; i < 160; i++) {
    const x = C.x + (api.rnd() * 2 - 1) * (GOB_FLOOR.hw - 2), z = C.z + (api.rnd() * 2 - 1) * (GOB_FLOOR.hd - 2);
    if (Math.abs(x - C.x) < SQUARE + 8 && Math.abs(z - C.z) < SQUARE + 8) continue;
    if (Math.hypot(x - GOB_ARRIVAL.x, z - GOB_ARRIVAL.z) < 10 || Math.hypot(x - back.x, z - back.z) < 5) continue;
    if (Math.hypot(x - GOB_HUT.x, z - GOB_HUT.z) < GOB_HUT.r + 6) continue;
    if (path.some(([px, pz]) => Math.hypot(px - x, pz - z) < 6)) continue;
    if (GOB_HOUSES.some((hs) => Math.hypot(hs.x - x, hs.z - z) < hs.r + 3)) continue;
    trees.push({ x, y, z, yaw: api.rnd() * 6, scale: 0.9 + api.rnd() * 0.7 });
  }
  api.flora('pine', trees, { trunk: 0.035, patch: (m) => { m.color.multiplyScalar(0.35).lerp(new Color(0x3a1a6a), 0.5); } });

  // The purple full moon over the roofs, north (0-3 s): huge, low.
  const moon = purpleMoon(70);
  moon.position.set(C.x + 40, y + 110, C.z - 360);
  api.group.add(moon);

  // ===== The way back =====
  api.place(portal(back.x, y + 2.6, back.z, 2.2, { vertical: true, facing: Math.PI / 2, colors: [0x1a3a10, 0x8aff4a] }));
  links.push({ at: new Vector3(back.x, y + 1, back.z), radius: 1.7, height: 3, to: gobReturn(), name: 'The Island' });

  api.realm(null);
  return links;
}
