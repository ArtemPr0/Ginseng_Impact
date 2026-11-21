/**
 * PvP arenas, carved out of places that already exist (no new models): a centre, a ring the storm wall keeps you in,
 * and spawn points round it. Mobs are put away for a PvP match (CombatSystem.stashMobs); the buildings stay, and break.
 */
import type { ArenaId } from '../net/Protocol';
import { CASTLE_HALL, PIT } from './world';
import { PIT_RING } from '../world/Pit';

export interface Arena {
  id: ArenaId;
  name: string;
  blurb: string;
  /** The realm it is in (null: the island). */
  zone: string | null;
  x: number;
  z: number;
  /** The storm wall's radius. */
  r: number;
  spawns: Array<{ x: number; z: number }>;
}

/** `n` spawns on an ellipse (rz defaults to a circle). */
const ring = (x: number, z: number, r: number, n: number, turn = 0, rz = r) =>
  Array.from({ length: n }, (_v, i) => ({ x: x + Math.cos(turn + (i / n) * Math.PI * 2) * r, z: z + Math.sin(turn + (i / n) * Math.PI * 2) * rz }));

export const ARENAS: Record<ArenaId, Arena> = {
  pit: {
    id: 'pit', name: 'The Pit', blurb: 'A bare stone ring over the clouds. Nothing to hide behind: pure combat.',
    zone: PIT.id, x: PIT.x, z: PIT.z, r: PIT_RING,
    spawns: ring(PIT.x, PIT.z, 14, 4, Math.PI / 4),
  },
  throne: {
    id: 'throne', name: 'Throne Hall', blurb: 'A pillared moonlit hall. Tight, brutal, nowhere to hide.',
    zone: CASTLE_HALL.id, x: CASTLE_HALL.x, z: CASTLE_HALL.z + 1, r: 12.5,
    spawns: [{ x: CASTLE_HALL.x - 9, z: CASTLE_HALL.z + 9 }, { x: CASTLE_HALL.x + 9, z: CASTLE_HALL.z - 7 }, { x: CASTLE_HALL.x + 9, z: CASTLE_HALL.z + 9 }, { x: CASTLE_HALL.x - 9, z: CASTLE_HALL.z - 7 }],
  },
  plaza: {
    id: 'plaza', name: 'Lune Plaza', blurb: "Yung Lune's marble plaza. Towers to climb, houses to throw.",
    // (The plaza is 50 m across east-west and falls away past it: the wall and the spawns stay on the marble.)
    zone: 'galaxy', x: 1007.4, z: -5, r: 24,
    spawns: ring(1007.4, -5, 14, 6, 0.4, 20),
  },
  bridge: {
    id: 'bridge', name: 'Vortex Bridge', blurb: 'The island heart: the eye, the bridge, the mushrooms, the village.',
    zone: null, x: 0, z: 32, r: 42,
    spawns: ring(0, 32, 30, 6),
  },
};

export const ARENA_ORDER: ArenaId[] = ['pit', 'plaza', 'throne', 'bridge'];

/** Realms that are only an arena (nothing of the adventure in them): co-op never leaves anyone there (2026-11-21). */
export const ARENA_ONLY_ZONES: ReadonlySet<string> = new Set([PIT.id]);
