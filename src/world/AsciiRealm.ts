/**
 * The Glyph Gorge (data/world ASCII; round 9 reels: ansenjeo's dream ASCII MMORPG Df-HyTeOhox, ztryfu's dokkaebi
 * Df_JH2FhK_G and DgDis3ozpku). Everything here is drawn in text by the renderer (Look.ascii): a mossy gorge whose far
 * end is a waterfall into a plunge pool, a straw hut on a rock ledge beside it and the traveller in the straw hat on a
 * stone by the water ("a peaceful little spot to relax"); the river runs south out of the gorge to a gothic church
 * behind an iron railing, lamp posts along the path, a teal tree and a dark round pond, where the dokkaebi walk.
 *
 * North is -z. Every structure is a Meshy model by id (nothing shows until its file exists); the floor, the water and
 * the falls are the shared surfaces.
 */
import { Group, Vector3 } from 'three';
import { MODELS } from '../data/models';
import { ASCII } from '../data/world';
import { POND } from '../game/TypoInfect';
import { grassGround, pavedRoad } from '../render/Floors';
import { PRESENT_MODELS } from '../data/colliderGrids';
import { cascade } from './Falls';
import { fire } from './Fire';
import type { Placement } from './Flora';
import { modelLandmark } from './ModelLandmark';
import { portal, type PortalLink } from './Portal';
import type { RealmApi } from './Realms';
import { poolWater, waterRibbon } from './Water';

/** Where the island's way in stands: in the dead wood just north of the chasm (free, level ground, out of the Ember Rider's reach). */
export const ASCII_GATE = { x: 0, z: -92 } as const;
/** Where you arrive in the gorge, looking up it at the falls. */
export const ASCII_ARRIVAL = { x: ASCII.x, z: ASCII.z + 14 } as const;

const C = ASCII;
/** The mossy cliff model's proportions (mossy-cliff.glb: width and depth as fractions of its height). */
export const CLIFF = { height: 14, width: 0.68, depth: 0.505 } as const;
/** The head wall: four cliffs across the gorge's end, their faces on this line. */
const HEAD_Z = C.z - 72, HEAD_SCALE = 1.1;
/** The falls' lip (on the head wall's face), the pool under it, the ledge with the hut. */
export const ASCII_FALLS = { x: C.x, z: HEAD_Z + (CLIFF.depth * CLIFF.height * HEAD_SCALE) / 2, top: 15 } as const;
export const ASCII_POOL = { x: C.x, z: C.z - 59, r: 9 } as const;
export const ASCII_LEDGE = { x: C.x - 13, z: C.z - 47 } as const;
/** The traveller's stone, on the bank just south-east of the pool (outside its water). */
export const ASCII_REST = { x: C.x + 9, z: C.z - 41, top: 0.15 } as const;
/** The church street: the path from the river's mouth south to the church door. */
export const ASCII_CHURCH = { x: C.x, z: C.z + 58 } as const;

/**
 * The street's paving (ztryfu's DhGcxAGzOlX, the road the horde comes down): flagstones from the river's mouth to
 * the church door, between the railings (they stand at x +/- 4.2).
 */
export const ASCII_ROAD = { x: C.x, hw: 3.6, z0: C.z + 20, z1: C.z + 47.5 } as const;

/**
 * The three in straw hats who stand in the church yard and watch the dark pond (Dg-6zsGzvl-: robed, hatted figures in
 * the background of "typos infect"): in a loose row south of the pond, the scene's two spots between them and the
 * water and the church behind them, clear of the run the pilgrims come in by (it passes 4 m in front of them) and of
 * where the wave's typos come out. `yaw`: the way each faces, (cos, sin): at the pond. `scale`: no two the same height.
 */
export const ASCII_WATCHERS: ReadonlyArray<{ x: number; z: number; yaw: number; scale: number }> = ([[-22.4, 48.2, 1.03], [-17.6, 49.4, 0.96], [-13.6, 48.9, 1]] as const)
  .map(([dx, dz, scale]) => { const x = C.x + dx, z = C.z + dz; return { x, z, yaw: Math.atan2(POND.z - z, POND.x - x), scale }; });

/** Rotation that turns a model's front (local +z) toward world direction `yaw` (cos, sin). */
const face = (yaw: number) => Math.PI / 2 - yaw;

/** The church railing: rail top as a fraction of the panel's height, panel length per height, the step between panels. */
export const FENCE = { top: 0.78, aspect: 2.21, step: 3.5 } as const;

/**
 * The gorge's walls: cliffs down both sides (facing across, `across`) and four across its head, every cliff
 * overlapping the next so no slit shows the field behind. `rnd` jitters size and turn.
 */
export function asciiCliffs(rnd: () => number): Array<{ x: number; z: number; scale: number; yaw: number; across: boolean }> {
  const out: Array<{ x: number; z: number; scale: number; yaw: number; across: boolean }> = [];
  for (let z = C.z - 66; z <= C.z - 6; z += 8.5) {
    for (const side of [-1, 1]) {
      const scale = 1 + rnd() * 0.2;
      out.push({ x: C.x + side * (21 + Math.sin(z) * 1.5), z, scale, yaw: face(side < 0 ? 0 : Math.PI) + (rnd() - 0.5) * 0.2, across: true });
    }
  }
  for (const x of [-15, -5, 5, 15]) out.push({ x: C.x + x, z: HEAD_Z, scale: HEAD_SCALE, yaw: face(Math.PI / 2), across: false });
  return out;
}

/** The gorge's river from the pool to the street (world x, y, z), wandering a little. */
export function asciiRiver(): Array<[number, number, number]> {
  const pts: Array<[number, number, number]> = [];
  for (let z = ASCII_POOL.z + ASCII_POOL.r - 1; z <= C.z + 19; z += 3) pts.push([C.x + Math.sin((z - C.z) * 0.07) * 4, C.y + 0.04, z]);
  return pts;
}

export function buildAscii(api: RealmApi): PortalLink[] {
  const links: PortalLink[] = [];
  const y = C.y;

  // ===== The way in, on the island =====
  // (Opens once the gorge has its walls: without the Meshy cliffs it is a falls pouring out of the empty sky.)
  const open = PRESENT_MODELS.has('mossy-cliff') || (typeof location !== 'undefined' && /[?&]ascii\b/.test(location.search));
  const gx = ASCII_GATE.x, gz = ASCII_GATE.z, gy = api.h(gx, gz);
  // (A vortex in the text's own colours: moss green and white, so it reads as the place it leads to.)
  if (open) api.place(portal(gx, gy + 2.6, gz, 2.2, { vertical: true, facing: Math.PI / 2, colors: [0x06240f, 0x3cdc78] }));
  if (open) links.push({ at: new Vector3(gx, gy + 1, gz), radius: 1.7, height: 3, to: { x: ASCII_ARRIVAL.x, z: ASCII_ARRIVAL.z, yaw: -Math.PI / 2, cameraYaw: 0 }, name: ASCII.name });

  api.realm(ASCII.id);
  // The ground: mossy grass the whole way; solid underfoot.
  api.group.add(grassGround(C.x, C.z, 120, 160, y));
  // (The church street's flagstones, a finger over the lawn: the same ground underfoot.)
  api.group.add(pavedRoad(ASCII_ROAD.x, (ASCII_ROAD.z0 + ASCII_ROAD.z1) / 2, ASCII_ROAD.hw, ASCII_ROAD.z1 - ASCII_ROAD.z0, y + 0.012));
  api.place({ object: new Group(), footprints: [{ kind: 'box', x: C.x, z: C.z, hw: 60, hd: 80, top: y }] });

  // ===== The gorge: mossy cliffs either side and across its head, the falls pouring off the head wall =====
  for (const c of asciiCliffs(api.rnd)) api.place(modelLandmark('mossy-cliff', c.x, c.z, y, { yaw: c.yaw, scale: c.scale }));
  const F = ASCII_FALLS;
  api.place(cascade({ x: F.x, z: F.z, top: y + F.top, height: F.top, width: 7, yaw: 0, curve: 2.4, foot: true }));
  api.place(poolWater(ASCII_POOL.x, ASCII_POOL.z, ASCII_POOL.r, y + 0.06));
  api.place(waterRibbon(asciiRiver(), 2.6, [0x0a2030, 0x3a8cb0, 0xe0f4ff], 2.2));

  // Mossy boulders along the banks (Df-HyTeOhox's foreground glyph-boulders).
  const rocks: Array<[number, number, number]> = [[-6, -40, 1.4], [7, -38, 1.1], [-9, -30, 1.7], [9, -24, 1.3], [-7, -16, 1.0], [10, -10, 1.6], [-12, -4, 1.2], [11, -62, 0.9], [-11, -63, 1.0]];
  for (const [dx, dz, s] of rocks) api.place(modelLandmark('floating-rock', C.x + dx, C.z + dz, y - 0.3 * s, { scale: s, yaw: api.rnd() * 6 }));

  // ===== The rest spot: a straw hut on the bank by the falls, a fire, the traveller on his stone =====
  // (On the grass: a ledge needs a rock model under it, and the reel's ledge is part of the cliff.)
  const L = ASCII_LEDGE;
  api.place(modelLandmark('straw-hut', L.x, L.z, y, { yaw: face(Math.atan2(2, 3)) }));
  api.vfx(fire(L.x + 3.4, y + 0.3, L.z + 3, 0.45, 10));
  // (The traveller himself is folk, 'ascii-traveller', standing on this stone; its top a hand over the grass.)
  const R = ASCII_REST;
  api.flora('stepping-stone', [{ x: R.x, y: y + R.top - 0.133 * 1.8, z: R.z, yaw: 0.4, scale: 1.8 }]);
  api.place({ object: new Group(), footprints: [{ kind: 'cyl', x: R.x, z: R.z, r: 0.85, top: y + R.top }] });

  // ===== The church street (Df_JH2FhK_G): an iron railing either side of the path, lamps, a teal tree, a dark pond =====
  const ch = ASCII_CHURCH;
  api.place(modelLandmark('drowned-church', ch.x, ch.z, y, { yaw: face(-Math.PI / 2) }));
  for (let z = C.z + 22; z <= ch.z - 12; z += FENCE.step) {
    for (const side of [-1, 1]) api.place(modelLandmark('iron-fence', C.x + side * 4.2, z, y, { yaw: face(side < 0 ? 0 : Math.PI) }));
  }
  const lamps: Placement[] = [];
  for (let z = C.z + 24; z <= ch.z - 12; z += 9) for (const side of [-1, 1]) lamps.push({ x: C.x + side * 5.4, y, z, yaw: face(side < 0 ? 0 : Math.PI), scale: 1 });
  api.flora('gothic-lamp', lamps);
  for (const l of lamps) api.place({ object: new Group(), footprints: [{ kind: 'cyl', x: l.x, z: l.z, r: 0.2, top: y + 3.2 }] });
  api.place(modelLandmark('gnarled-tree', C.x + 15, C.z + 34, y, { yaw: 1.2 }));
  api.place(poolWater(C.x - 14, C.z + 36, 4.5, y + 0.06));

  // ===== The yard's watchers (Dg-6zsGzvl-): three in straw hats standing by, looking at the pond and whatever happens at it =====
  // (Solid, as everything that stands is: the traveller's body has no baked collider, so each gets a post his own
  // width. Each starts his idle sway somewhere else in it, or the three would move as one.)
  ASCII_WATCHERS.forEach((w, i) => {
    const top = y + MODELS['straw-hat-traveller'].height * w.scale;
    api.place(modelLandmark('straw-hat-traveller', w.x, w.z, y, {
      yaw: face(w.yaw), scale: w.scale, collider: 'manual', footprints: [{ kind: 'cyl', x: w.x, z: w.z, r: 0.4, top }],
      onLoad: (m) => { m.play('idle', { at: i / ASCII_WATCHERS.length }); },
    }));
  });

  // ===== The way back: a vortex on the west bank at the river's mouth, off the path =====
  const back = { x: C.x - 10, z: C.z + 17 };
  api.place(portal(back.x, y + 2.6, back.z, 2.2, { vertical: true, facing: 0, colors: [0x06240f, 0x3cdc78] }));
  links.push({ at: new Vector3(back.x, y + 1, back.z), radius: 1.7, height: 3, to: { x: gx, z: gz + 4, yaw: Math.PI / 2, cameraYaw: Math.PI }, name: 'The Island' });

  api.realm(null);
  return links;
}
