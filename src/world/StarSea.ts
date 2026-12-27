/**
 * The Star Sea (data/world STARSEA; vael.stry's "Space adventures Pt. 4", Dfe2AcaPqWM). The reel, shot by shot:
 * - 0-3 s: a witch tower beside a long red-lit rail bridge running through a swirling violet-and-red nebula vortex;
 * - 4-7 s: a skeleton wizard in steampunk goggles (one red lens, one violet) in his potion shop, a violet portal window;
 * - 8-10 s: the same wizard surfing a wooden board down a glowing blue cosmic river past lavender crystal shards;
 * - 10-13 s: flying galleons with cyan-lit keels moored over a sea of red-and-blue cloud under a huge purple moon.
 *
 * Here: one street of glowing cobbles hung in the nebula (you arrive at its south end), crooked witch towers down both
 * edges (each crag wholly on the land), lava running in a gutter down both long edges and pouring off them into the
 * clouds, the river running its length to pour off the south end, the wizard surfing it and, between
 * rides, selling potions from his shop on the west side; galleons off both edges; the rail bridge running on north
 * from the street's end into the vortex. North is -z. Every structure is a Meshy model by id.
 */
import { Color, Group, Vector3 } from 'three';
import { CLOUD_LEVEL, STARSEA } from '../data/world';
import type { Footprint } from './Colliders';
import { flagstoneFloor } from '../render/Floors';
import { glowSprite } from '../render/Glow';
import { mistLayers } from '../render/LeanFx';
import { purpleMoon } from '../render/PurpleMoon';
import { yawToRotation } from '../models/ModelRig';
import { cascade } from './Falls';
import type { Placement } from './Flora';
import { modelLandmark } from './ModelLandmark';
import { portal, type PortalLink } from './Portal';
import type { RealmApi } from './Realms';
import { waterRibbon } from './Water';

const C = STARSEA;

/**
 * The street: half-width and half-depth of its glowing cobbles. (26 m wide a side until 2026-12-26: the towers' crags,
 * centred a metre in from that edge, hung half over the cloud sea. "Expand the land.")
 */
export const STAR_FLOOR = { hw: 38, hd: 75 } as const;
/** Half the width of a witch tower's crag per unit of its scale (m; measured in the running game: 14.6 m across at 0.5). */
export const TOWER_HALF = 15;
/** Where you arrive, at the street's south end, looking up it. */
export const STAR_ARRIVAL = { x: C.x - 6, z: C.z + 64 } as const;
/** Where the island's way in stands: the west cliffs under the castle, over the cloud sea (free, level ground). */
export const STAR_GATE = { x: -96, z: 26 } as const;
/** The potion shop: the wizard's spot behind his shelves on the street's west side. */
export const STAR_SHOP = { x: C.x - 12, z: C.z - 6 } as const;

/** The witch towers (the wizard tower, crooked and red-windowed): down both edges of the street. */
export const STAR_TOWERS: ReadonlyArray<{ x: number; z: number; scale: number }> = [
  { x: C.x - 25, z: C.z + 42, scale: 0.55 }, { x: C.x + 25, z: C.z + 26, scale: 0.6 },
  { x: C.x - 25, z: C.z - 32, scale: 0.62 }, { x: C.x + 25, z: C.z - 18, scale: 0.5 },
  { x: C.x + 25, z: C.z - 58, scale: 0.58 },
];

/** The galleons off the street's edges over the cloud sea: where each hangs, how high, which way its bow points. */
export const SHIPS: ReadonlyArray<{ x: number; z: number; y: number; yaw: number }> = [
  { x: C.x - 54, z: C.z + 30, y: 3, yaw: -Math.PI / 2 },
  { x: C.x - 64, z: C.z - 34, y: 9, yaw: -Math.PI / 2 + 0.3 },
  { x: C.x + 58, z: C.z + 4, y: 6, yaw: Math.PI / 2 - 0.2 },
];

/**
 * The lava: its fall's body, its bright strands, and the gutter it runs in (deep, flowing, crest): the gutter's middle
 * `in` m from the land's edge and `half` m to either side of that, so it runs to the lip the falls leave from.
 */
export const STAR_LAVA = { fall: new Color(1.45, 0.36, 0.05), heat: new Color(1.0, 0.8, 0.4), gutter: [0x5a0a00, 0xff5a10, 0xffd070] as [number, number, number], in: 1.5, half: 1.5 } as const;
const LAVA = STAR_LAVA;

/**
 * The lava falls off the land's two long edges (the playtest of 2026-12-26: "have lava going off the edges of the
 * land"): where each leaves the edge, how wide, and which way it pours (a fall's yaw 0 pours toward +z). Six a side,
 * the east side's set a little down the street from the west's, stone between them.
 */
export function starLava(): Array<{ x: number; z: number; yaw: number; width: number }> {
  const out: Array<{ x: number; z: number; yaw: number; width: number }> = [];
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
    out.push({ x: C.x + side * STAR_FLOOR.hw, z: C.z - 60 + i * 24 + (side > 0 ? 6 : 0), yaw: side * Math.PI / 2, width: 12 + ((i * 7 + (side > 0 ? 3 : 0)) % 3) * 2 });
  }
  return out;
}

/**
 * The rail bridge's sections: each this long (the model fits its length), this many of them; `width` is the walkable
 * deck between its railings and `deck` how far its deck sits above the model's base (measured from its collider grid).
 */
export const RAIL = { length: 12, count: 6, width: 2.2, deck: 2.03 } as const;

/** The river's line down the street (world x, y, z), north to south: wandering, never off the cobbles. */
export function starRiver(): Array<[number, number, number]> {
  const pts: Array<[number, number, number]> = [];
  for (let z = C.z - STAR_FLOOR.hd + 6; z <= C.z + STAR_FLOOR.hd; z += 3) pts.push([C.x + 6 + Math.sin((z - C.z) * 0.05) * 3, C.y + 0.05, z]);
  return pts;
}

/** How fast the wizard surfs (m/s), and the pause at the top before each ride. */
const SURF = { speed: 7, rest: 2 } as const;

/** The river and its segment lengths, built once (surferAt runs every frame). */
let surfPath: { r: Array<[number, number, number]>; segs: number[]; total: number } | null = null;
function surfRiver(): { r: Array<[number, number, number]>; segs: number[]; total: number } {
  if (surfPath) return surfPath;
  const r = starRiver();
  const segs: number[] = [];
  let total = 0;
  for (let i = 1; i < r.length; i++) { const d = Math.hypot(r[i][0] - r[i - 1][0], r[i][2] - r[i - 1][2]); segs.push(d); total += d; }
  return (surfPath = { r, segs, total });
}

/**
 * Where the surfing wizard is at `t` seconds (on the river, heading downstream; back at the top after each ride).
 * Pass `out` to fill a scratch instead of allocating (the per-frame caller does).
 */
export function surferAt(t: number, out: { x: number; z: number; heading: number } = { x: 0, z: 0, heading: 0 }): { x: number; z: number; heading: number } {
  const { r, segs, total } = surfRiver();
  const ride = total / SURF.speed + SURF.rest;
  let s = Math.max(0, (t % ride) - SURF.rest) * SURF.speed;
  for (let i = 0; i < segs.length; i++) {
    if (s <= segs[i] || i === segs.length - 1) {
      const k = Math.min(1, s / segs[i]);
      const a = r[i], b = r[i + 1];
      out.x = a[0] + (b[0] - a[0]) * k; out.z = a[2] + (b[2] - a[2]) * k; out.heading = Math.atan2(b[2] - a[2], b[0] - a[0]);
      return out;
    }
    s -= segs[i];
  }
  const a = r[r.length - 2], b = r[r.length - 1];
  out.x = b[0]; out.z = b[2]; out.heading = Math.atan2(b[2] - a[2], b[0] - a[0]);
  return out;
}

/** The rail bridge's sections, from the street's north end on north (centre and deck top of each). */
export function starBridge(): Array<{ x: number; z: number; top: number }> {
  const z0 = C.z - STAR_FLOOR.hd - RAIL.length / 2;
  return Array.from({ length: RAIL.count }, (_, i) => ({ x: C.x - 4, z: z0 - i * RAIL.length, top: C.y }));
}

export function buildStarSea(api: RealmApi): PortalLink[] {
  const links: PortalLink[] = [];
  const y = C.y;
  const VIOLET: [number, number] = [0x1a0640, 0xb04aff];

  // ===== The way in, on the island: the west cliffs under the castle =====
  const gx = STAR_GATE.x, gz = STAR_GATE.z, gy = api.h(gx, gz);
  api.place(portal(gx, gy + 2.6, gz, 2.2, { vertical: true, facing: 0, colors: [0x3a0a20, 0xff5a3a] }));
  links.push({ at: new Vector3(gx, gy + 1, gz), radius: 1.7, height: 3, to: { x: STAR_ARRIVAL.x, z: STAR_ARRIVAL.z, yaw: -Math.PI / 2, cameraYaw: 0 }, name: C.name });

  api.realm(C.id);
  // ===== The street: glowing cobbles over nothing, the red of the nebula in their cracks (11 s) =====
  api.group.add(flagstoneFloor(C.x, C.z, STAR_FLOOR.hw * 2, STAR_FLOOR.hd * 2, y, new Color(0.95, 0.22, 0.12)));
  api.place({ object: new Group(), footprints: [{ kind: 'box', x: C.x, z: C.z, hw: STAR_FLOOR.hw, hd: STAR_FLOOR.hd, top: y }] });
  // Lava down both long edges, in a gutter just inside each, pouring off between the towers into the cloud sea.
  for (const side of [-1, 1]) {
    const gx2 = C.x + side * (STAR_FLOOR.hw - LAVA.in);
    const run: Array<readonly [number, number, number]> = [];
    for (let z = C.z - STAR_FLOOR.hd + 2; z <= C.z + STAR_FLOOR.hd - 2; z += 4) run.push([gx2, z, y + 0.04]);
    api.place(waterRibbon(run, LAVA.half, LAVA.gutter, 1.4));
  }
  const drop = y - (CLOUD_LEVEL.starsea ?? -28) + 2;
  for (const f of starLava()) api.place(cascade({ x: f.x, z: f.z, top: y, height: drop, width: f.width, yaw: f.yaw, curve: 1.2, color: LAVA.fall, foam: LAVA.heat, foot: false, quiet: true }));
  // Red and violet haze below the street's edges, over the cloud sea.
  api.group.add(mistLayers(C.x, C.z, 220, 300, y - 6, 0x8a1a3a, 0.22));
  api.group.add(mistLayers(C.x, C.z, 260, 320, y - 11, 0x3a2aa0, 0.2));

  // ===== The witch towers down both edges (0-3 s, 11 s), red lanterns between them =====
  for (const t of STAR_TOWERS) api.place(modelLandmark('tower', t.x, t.z, y - 0.4, { scale: t.scale, yaw: t.x < C.x ? Math.PI / 2 : -Math.PI / 2 }));
  const lamps: Placement[] = [];
  for (let z = C.z - 66; z <= C.z + 66; z += 12) for (const side of [-1, 1]) {
    const l = { x: C.x + side * 15, y, z: z + (side > 0 ? 6 : 0), yaw: 0, scale: 1 };
    // (None inside a tower's base, none in the potion shop.)
    if (STAR_TOWERS.some((t) => Math.sign(t.x - C.x) === side && Math.abs(t.z - l.z) < 10)) continue;
    if (Math.hypot(l.x - STAR_SHOP.x, l.z - STAR_SHOP.z) < 5) continue;
    lamps.push(l);
  }
  api.flora('lantern-post', lamps);
  for (const l of lamps) api.place({ object: new Group(), footprints: [{ kind: 'cyl', x: l.x, z: l.z, r: 0.2, top: y + 2.5 }] });

  // ===== The cosmic river (8-10 s): glowing blue down the street, lavender crystals on its banks, off the south end =====
  const river = starRiver();
  // (waterRibbon takes its points as x, z, y.)
  api.place(waterRibbon(river.map(([x, ry, z]) => [x, z, ry] as const), 2.4, [0x120a6a, 0x4a6aff, 0xe6dcff], 4));
  const end = river.at(-1)!;
  // (All the way down into the cloud sea, no plunge pool: it falls into the void.)
  api.place(cascade({ x: end[0], z: C.z + STAR_FLOOR.hd, top: y, height: y - (CLOUD_LEVEL.starsea ?? -28) + 2, width: 4.8, yaw: 0, curve: 1.6, color: new Color(0x6a7aff), foot: false }));
  const crystals: Placement[] = [];
  for (let i = 2; i < river.length - 2; i += 3) {
    const [x, , z] = river[i];
    const side = i % 2 ? 1 : -1;
    crystals.push({ x: x + side * (3.2 + api.rnd() * 0.8), y, z, yaw: api.rnd() * 6, scale: 0.9 + api.rnd() * 0.8 });
  }
  api.flora('purple-crystal', crystals, { patch: (m) => { m.color.set(0xc8b0ff); m.emissive?.set(0x6a3ad8); m.emissiveIntensity = 0.6; } });

  // The wizard on his board, surfing it down and starting again from the top: only while nobody is at his shop (one
  // Professor Brasseye at a time; he is behind his shelves the moment a customer comes near).
  {
    let t = 0;
    const s = { x: 0, z: 0, heading: 0 };
    const body: Footprint = { kind: 'cyl', x: river[0][0], z: river[0][2], r: 0.55, top: y + 1.9 };
    api.moving?.(body);
    // (His board: a round plank door laid flat, the nearest thing the game has to the reel's wooden board.)
    const board = modelLandmark('treehouse-door', 0, 0, 0, { collider: 'none' });
    const rider = modelLandmark('goggle-wizard', river[0][0], river[0][2], y, { clip: 'surf', collider: 'none',
      update: (dt, root, model, player) => {
        t += dt;
        surferAt(t, s);
        const away = !player || Math.hypot(player.x - STAR_SHOP.x, player.z - STAR_SHOP.z) > 28;
        root.visible = away;
        body.x = s.x; body.z = s.z;
        body.top = away ? y + 1.9 : y - 50;
        root.position.set(s.x, y + 0.22 + Math.sin(t * 3) * 0.05, s.z);
        root.rotation.y = yawToRotation(s.heading);
        // (Side-on to the board, knees bent, as a surfer stands: turned a quarter off the way he goes.)
        if (model) model.root.rotation.y = Math.PI / 2;
        root.rotation.z = Math.sin(t * 1.7) * 0.06;
      } });
    board.root.scale.set(0.75, 0.75, 0.75);
    board.root.rotation.x = -Math.PI / 2;
    board.root.position.set(0, -0.08, 0.85);
    rider.root.add(board.root);
    api.place(rider);
  }

  // ===== The potion shop (4-7 s): shelves of bottles behind the goggled wizard, a violet portal window over them =====
  const S = STAR_SHOP;
  for (const dz of [-2.1, 2.1]) api.place(modelLandmark('bottle-shelf', S.x - 2.2, S.z + dz, y, { yaw: Math.PI / 2 }));
  api.place(portal(S.x - 2.6, y + 3.6, S.z, 1.1, { vertical: true, facing: 0, colors: VIOLET }));
  api.flora('potion-bottle', [-1.2, -0.4, 0.5, 1.3].map((dz, i) => ({ x: S.x + 1.4, y, z: S.z + dz, yaw: i, scale: 0.9 + (i % 2) * 0.3 })));

  // ===== The galleons (10-13 s), bobbing over the cloud sea, their keels glowing cyan =====
  SHIPS.forEach((sh, i) => {
    let t = i * 2.1;
    const glow = glowSprite(0x37f5ff, 18, 0.55);
    glow.position.set(0, 1.2, 0);
    api.place(modelLandmark('sky-galleon', sh.x, sh.z, y + sh.y, { yaw: yawToRotation(sh.yaw), collider: 'none',
      onLoad: (m) => m.root.parent?.add(glow),
      update: (dt, root) => {
        t += dt;
        root.position.y = y + sh.y + Math.sin(t * 0.6) * 0.6;
        root.rotation.z = Math.sin(t * 0.45) * 0.04;
        root.rotation.x = Math.sin(t * 0.38) * 0.02;
      } }));
  });
  // The purple moon over them, far off west.
  const moon = purpleMoon(60);
  moon.position.set(C.x - 420, y + 150, C.z - 60);
  api.group.add(moon);

  // ===== The rail bridge (0-3 s): north from the street's end into the vortex, a witch tower at its far end =====
  const bridge = starBridge();
  for (const b of bridge) {
    api.place(modelLandmark('rail-bridge', b.x, b.z, b.top - RAIL.deck, { yaw: Math.PI / 2, collider: 'manual',
      footprints: [{ kind: 'box', x: b.x, z: b.z, hw: RAIL.width / 2, hd: RAIL.length / 2, top: b.top }] }));
  }
  const far = bridge.at(-1)!;
  // The landing at its far end, big enough that its tower stands wholly on it, east of where the bridge comes in.
  const land = { x: far.x, z: far.z - RAIL.length / 2 - 14 };
  api.group.add(flagstoneFloor(land.x, land.z, 36, 28, y, new Color(0.95, 0.22, 0.12)));
  api.place({ object: new Group(), footprints: [{ kind: 'box', x: land.x, z: land.z, hw: 18, hd: 14, top: y }] });
  api.place(modelLandmark('tower', land.x + 6.5, land.z - 5, y - 0.4, { scale: 0.55 }));

  // ===== The way back: a vortex beside where you arrive =====
  const back = { x: C.x - 12, z: C.z + 70 };
  api.place(portal(back.x, y + 2.6, back.z, 2.2, { vertical: true, facing: Math.PI / 2, colors: [0x3a0a20, 0xff5a3a] }));
  links.push({ at: new Vector3(back.x, y + 1, back.z), radius: 1.7, height: 3, to: { x: gx + 4, z: gz, yaw: 0, cameraYaw: -Math.PI / 2 }, name: 'The Island' });

  api.realm(null);
  return links;
}
