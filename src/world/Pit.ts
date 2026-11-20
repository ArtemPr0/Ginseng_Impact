/**
 * The Pit (data/world PIT): the PvP arena with nothing in it but the fight (playtest 2026-11-20). A round floor over
 * the cloud sea (render/Floors pitFloor) and its collider; the rune ring is the storm wall's line (data/arenas).
 */
import { pitFloor } from '../render/Floors';
import { PIT } from '../data/world';
import type { RealmApi } from './Realms';
import { Group } from 'three';

/** The floor's radius; the rune ring (the storm wall) sits inside it. */
export const PIT_FLOOR = 25;
export const PIT_RING = 21;

export function buildPit(api: RealmApi): void {
  api.realm(PIT.id);
  api.group.add(pitFloor(PIT.x, PIT.z, PIT_FLOOR, PIT_RING, PIT.y));
  api.place({ object: new Group(), footprints: [{ kind: 'cyl', x: PIT.x, z: PIT.z, r: PIT_FLOOR, top: PIT.y }] });
  api.realm(null);
}
