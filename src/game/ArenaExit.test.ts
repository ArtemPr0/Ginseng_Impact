import { describe, expect, it } from 'vitest';
import { worldSpot } from './ArenaExit';

const spawn = { zone: 'island', x: 0, y: 2, z: 40, yaw: 0 };

describe('worldSpot: never the Pit (the playtest of 2026-11-21: a refresh put a co-op guest back in the arena)', () => {
  it('in the world: right here', () => {
    const here = { zone: 'vale', x: 1000, y: 5, z: 900, yaw: 1 };
    expect(worldSpot(here, null, spawn)).toEqual(here);
  });
  it('in the Pit: the last spot in the world it stood on', () => {
    const last = { zone: 'island', x: 30, y: 4, z: 12, yaw: 2 };
    expect(worldSpot({ zone: 'pit', x: -1000, y: 0, z: 2200, yaw: 0 }, last, spawn)).toEqual(last);
  });
  it('in the Pit with nowhere before it: the spawn', () => {
    expect(worldSpot({ zone: 'pit', x: -1000, y: 0, z: 2200, yaw: 0 }, null, spawn)).toEqual(spawn);
  });
});
