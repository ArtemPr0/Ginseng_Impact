import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { setHidden, zoneShows } from './ZoneShow';

describe('what a place shows when the hero comes back to it (review W1, round 10)', () => {
  it('an opened chest hidden with setHidden stays hidden through a portal round trip', () => {
    const chest = new Group();
    setHidden(chest, true);
    expect(chest.visible).toBe(false);
    expect(zoneShows(chest, 'bones')).toBe(false);
    expect(zoneShows(chest, null)).toBe(false);
  });

  it('shown again (the chest back after its respawn), the island shows it', () => {
    const chest = new Group();
    setHidden(chest, true);
    setHidden(chest, false);
    expect(chest.visible).toBe(true);
    expect(zoneShows(chest, null)).toBe(true);
    expect(zoneShows(chest, 'vale')).toBe(false);
  });

  it('a realm\'s group shows only in that realm', () => {
    const g = new Group(); g.name = 'realm:bones';
    expect(zoneShows(g, 'bones')).toBe(true);
    expect(zoneShows(g, null)).toBe(false);
    expect(zoneShows(g, 'vale')).toBe(false);
  });

  it('the island\'s grass also shows in the realms that grow it (the Vale, the graveyard: review W2), nowhere else', () => {
    const grass = new Group();
    grass.userData.alsoIn = ['vale', 'graveyard'];
    expect(zoneShows(grass, null)).toBe(true);
    expect(zoneShows(grass, 'vale')).toBe(true);
    expect(zoneShows(grass, 'graveyard')).toBe(true);
    expect(zoneShows(grass, 'bones')).toBe(false);
  });
});
