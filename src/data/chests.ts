/**
 * Treasure chests at the points of interest, every one on real ground (the terrain or a realm's floor, outside the
 * buildings' footprints, clear of the NPCs' spots and the walkers' paths). Pure data: no three.js.
 *  - a hoard is the cracked coin block (coin-block.glb, DeOemU1BOZF) heaped with gold, glinting;
 *  - a cache is a barrel (barrel.glb) with a little put by;
 *  - a mimic looks like a hoard but is the bucket mob (data/enemies 'bucket') lying dormant until you reach for it.
 * `table` is a drop table like an enemy's (combat/Loot rollDrops), `shards` the Moon Shards inside, `respawn` the
 * seconds before an opened chest fills again.
 */
import type { Zone } from '../game/Events';
import { CELL, HALLS_SEED, maze, N } from '../world/BackroomsMaze';
import { HALLS } from './world';

export type ChestKind = 'hoard' | 'cache' | 'mimic';

export interface ChestDef {
  id: string;
  zone: Zone;
  x: number;
  z: number;
  kind: ChestKind;
  table: Array<{ itemId: string; chance: number }>;
  shards: [number, number];
  respawn: number;
}

/** Seconds before an opened chest fills again. */
export const CHEST_RESPAWN = 900;

/** The Endless Halls' empty store (world/Backrooms.ts): behind its last row of bare shelves. */
const HALLS_STORE = (() => {
  const c = maze(HALLS_SEED).special.store;
  return { x: HALLS.x - (N * CELL) / 2 + (c[0] + 0.5) * CELL, z: HALLS.z - (N * CELL) / 2 + (c[1] + 0.5) * CELL + 3.1 };
})();
/** Its dark room and its graffiti room, where something hooded walks. */
export const HALLS_HAUNTS = (() => {
  const m = maze(HALLS_SEED);
  return (['dark', 'graffiti'] as const).map((k) => ({ x: HALLS.x - (N * CELL) / 2 + (m.special[k][0] + 0.5) * CELL, z: HALLS.z - (N * CELL) / 2 + (m.special[k][1] + 0.5) * CELL }));
})();

export const CHESTS: ChestDef[] = [
  // ----- The island -----
  // On the forest gorge's floor beside the stream (its ribbon runs 2.6 m wide down x -64: the block's edge 0.5 m
  // from the water's), under the waterfall at its head (the troll keeps the far end). The floor is level here, y -0.3
  // from x -67.5 eastward; a metre further west it starts up the head's exit ramp.
  { id: 'gorge-head', zone: 'island', x: -66.5, z: -110, kind: 'hoard', respawn: CHEST_RESPAWN, shards: [40, 100],
    table: [{ itemId: 'rune-shard', chance: 0.7 }, { itemId: 'wisp-ember', chance: 0.5 }, { itemId: 'troll-hide', chance: 0.2 }, { itemId: 'moon-dew', chance: 0.5 }, { itemId: 'troll-club', chance: 0.03 }] },
  // Before the cathedral's west front (its wall ends at x 48), off the river road.
  { id: 'cathedral-front', zone: 'island', x: 44, z: -18, kind: 'hoard', respawn: CHEST_RESPAWN, shards: [40, 110],
    table: [{ itemId: 'wisp-ember', chance: 0.7 }, { itemId: 'rune-shard', chance: 0.5 }, { itemId: 'shade-horn', chance: 0.12 }, { itemId: 'lotus-tea', chance: 0.4 }, { itemId: 'horn-staff', chance: 0.03 }] },
  // The Frost March: in the snow north of the chasm, between the broken column and the colossus's shore.
  { id: 'frost-march', zone: 'island', x: 92, z: -88, kind: 'hoard', respawn: CHEST_RESPAWN, shards: [50, 120],
    table: [{ itemId: 'wisp-ember', chance: 0.6 }, { itemId: 'yeti-pelt', chance: 0.15 }, { itemId: 'rot-salve', chance: 0.3 }, { itemId: 'moon-dew', chance: 0.4 }, { itemId: 'glacier-maul', chance: 0.03 }] },
  // The castle terrace, east of the gate and the Antlered King's throne (the south wall ends at z 1), on the flat of
  // the castle's rock and off the worn road up to the gate (LAYOUT.paths[3]: 3.8 m from its centreline).
  { id: 'castle-terrace', zone: 'island', x: -80, z: 2, kind: 'hoard', respawn: CHEST_RESPAWN, shards: [40, 100],
    table: [{ itemId: 'sentinel-core', chance: 0.3 }, { itemId: 'rune-shard', chance: 0.6 }, { itemId: 'lotus-tea', chance: 0.4 }, { itemId: 'moon-dew', chance: 0.4 }, { itemId: 'crown-blade', chance: 0.05 }] },
  // Past the world tree's roots on its north-east side, away from the graves and the priest, and out of the Hollow
  // King's swing (at (44, -122) it sat 25 m from him, inside his arms' 26 m: the playtest of 2026-11-14).
  { id: 'world-tree', zone: 'island', x: 52, z: -116, kind: 'hoard', respawn: CHEST_RESPAWN, shards: [40, 110],
    table: [{ itemId: 'rune-shard', chance: 0.8 }, { itemId: 'wisp-ember', chance: 0.5 }, { itemId: 'rot-salve', chance: 0.3 }, { itemId: 'moon-dew', chance: 0.4 }, { itemId: 'warden-bough', chance: 0.03 }] },
  // The ruined arch in the dead wood east of the causeway's end.
  { id: 'ruin-north', zone: 'island', x: 12, z: -99, kind: 'cache', respawn: CHEST_RESPAWN, shards: [15, 35],
    table: [{ itemId: 'old-bone', chance: 0.6 }, { itemId: 'wisp-ember', chance: 0.6 }, { itemId: 'moon-dew', chance: 0.4 }, { itemId: 'travelers-blade', chance: 0.08 }] },
  // The broken column on the Frost March's edge, west of the yeti's grove.
  { id: 'ruin-east', zone: 'island', x: 76, z: -88, kind: 'cache', respawn: CHEST_RESPAWN, shards: [15, 40],
    table: [{ itemId: 'beast-fang', chance: 0.5 }, { itemId: 'rune-shard', chance: 0.6 }, { itemId: 'lotus-tea', chance: 0.4 }, { itemId: 'hunters-bow', chance: 0.08 }] },
  // A hoard half-buried in the dunes south of the desert's crystal sentries: the bucket under the gold.
  { id: 'desert-mimic', zone: 'island', x: 56, z: 48, kind: 'mimic', respawn: CHEST_RESPAWN, shards: [40, 100],
    table: [{ itemId: 'sentinel-core', chance: 0.35 }, { itemId: 'croc-hide', chance: 0.5 }, { itemId: 'rot-salve', chance: 0.3 }, { itemId: 'witch-staff', chance: 0.06 }] },
  // ----- Yung Lune's kingdom -----
  // At the threshold of the Skeleton Court's treasury (its west wing: the stone throne, the coin blocks, the galaxy
  // knights 11 m north), 2.2 m south of the crystals seeded over x 969.9..985.2, z -99.65..-79.85 (LeanQuarter.ts, a
  // scatter no test can reproduce) and 5.5 m west of the south-west dragon fountain (979.22, -76.55).
  { id: 'court-treasury', zone: 'galaxy', x: 973.76, z: -77.65, kind: 'hoard', respawn: CHEST_RESPAWN, shards: [60, 120],
    table: [{ itemId: 'sentinel-core', chance: 0.4 }, { itemId: 'rune-shard', chance: 0.6 }, { itemId: 'rot-salve', chance: 0.4 }, { itemId: 'lotus-tea', chance: 0.4 }, { itemId: 'crown-blade', chance: 0.06 }] },
  // In the snow at the chapel's west front corner: 3.4 m from its wall and 6.6 m west of its door (966, 75.85),
  // inside the ring round the chapel that its graves (10 m) and bare trees (9 m) are seeded clear of (LeanQuarter.ts,
  // a scatter no test can reproduce), so nothing grows into the chest; the first graves stand 3.6 m off.
  { id: 'chapel-graves', zone: 'galaxy', x: 959.4, z: 76.35, kind: 'hoard', respawn: CHEST_RESPAWN, shards: [40, 100],
    table: [{ itemId: 'old-bone', chance: 0.7 }, { itemId: 'wisp-ember', chance: 0.5 }, { itemId: 'rot-salve', chance: 0.3 }, { itemId: 'moon-dew', chance: 0.4 }, { itemId: 'tide-blade', chance: 0.03 }] },
  // Bucket Street: one more bucket among the buckets, at the head of the street between the purple mushrooms' north
  // line (z 2.65, every 3.54 m) and the diamond wizard mid-street (963.37, 7.65): 2.9 m from the nearest mushroom, 6.8 m
  // from him.
  { id: 'street-mimic', zone: 'galaxy', x: 969.6, z: 4.9, kind: 'mimic', respawn: CHEST_RESPAWN, shards: [40, 100],
    table: [{ itemId: 'lotus-tea', chance: 0.5 }, { itemId: 'rune-shard', chance: 0.5 }, { itemId: 'wisp-ember', chance: 0.5 }, { itemId: 'witch-staff', chance: 0.06 }] },
  // ----- The Sunken City -----
  // The square before the sea castle's gate, between the long tables of goblets.
  { id: 'sunken-square', zone: 'sunken', x: -1000, z: -52, kind: 'hoard', respawn: CHEST_RESPAWN, shards: [50, 120],
    table: [{ itemId: 'croc-hide', chance: 0.5 }, { itemId: 'river-pearl', chance: 0.2 }, { itemId: 'moon-dew', chance: 0.5 }, { itemId: 'rot-salve', chance: 0.3 }, { itemId: 'tide-blade', chance: 0.04 }] },
  // ----- The Dragon's Vale -----
  // On the grass beside the cobbled path from the stone bridge, at the foot of the crowned head's hill.
  { id: 'vale-hill', zone: 'vale', x: 936, z: 937, kind: 'cache', respawn: CHEST_RESPAWN, shards: [15, 40],
    table: [{ itemId: 'lotus-tea', chance: 0.5 }, { itemId: 'beast-fang', chance: 0.5 }, { itemId: 'old-bone', chance: 0.4 }, { itemId: 'hunters-bow', chance: 0.08 }] },
  // Under the fallen gate north of the street, the sentries' whole reason for standing there.
  { id: 'vale-gate', zone: 'vale', x: 1003, z: 844.7, kind: 'hoard', respawn: CHEST_RESPAWN, shards: [40, 100],
    table: [{ itemId: 'rune-shard', chance: 0.6 }, { itemId: 'sentinel-core', chance: 0.3 }, { itemId: 'moon-dew', chance: 0.5 }] },
  // By the dead men's fire in the north-west of the vale.
  { id: 'vale-camp', zone: 'vale', x: 921, z: 838, kind: 'cache', respawn: CHEST_RESPAWN, shards: [15, 40],
    table: [{ itemId: 'old-bone', chance: 0.6 }, { itemId: 'lotus-tea', chance: 0.5 }] },
  // On the castle's west shelf, at the far end of the chains.
  { id: 'vale-castle', zone: 'vale', x: 1120, z: 903, kind: 'hoard', respawn: CHEST_RESPAWN, shards: [60, 120],
    table: [{ itemId: 'wisp-ember', chance: 0.5 }, { itemId: 'rune-shard', chance: 0.6 }, { itemId: 'moon-dew', chance: 0.6 }] },
  // ----- The Alley of Graves -----
  // In the alley just past the candle shrine, on the way to the cyclops.
  { id: 'grave-shrine', zone: 'graveyard', x: 0, z: -984, kind: 'hoard', respawn: CHEST_RESPAWN, shards: [40, 110],
    table: [{ itemId: 'old-bone', chance: 0.7 }, { itemId: 'shade-horn', chance: 0.1 }, { itemId: 'rot-salve', chance: 0.4 }, { itemId: 'wisp-ember', chance: 0.4 }, { itemId: 'horn-staff', chance: 0.03 }] },
  // ----- The Endless Halls -----
  // Hidden behind the empty store's back row of shelves (THE END IS NEAR hangs over its north way in): the halls' one chest, rich (the plan of 2026-11-21).
  { id: 'halls-store', zone: 'halls', x: HALLS_STORE.x, z: HALLS_STORE.z, kind: 'hoard', respawn: CHEST_RESPAWN, shards: [80, 120],
    table: [{ itemId: 'rune-shard', chance: 0.9 }, { itemId: 'moon-dew', chance: 0.8 }, { itemId: 'wisp-ember', chance: 0.7 }, { itemId: 'shade-horn', chance: 0.3 }, { itemId: 'horn-staff', chance: 0.08 }] },
];

export function chestById(id: string): ChestDef | undefined {
  return CHESTS.find((c) => c.id === id);
}
