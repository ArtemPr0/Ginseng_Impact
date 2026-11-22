import { describe, expect, it } from 'vitest';
import { portalsOpen } from './Portals';

describe('portals (4-player playtest 2026-11-22: chasing the Lake Lurker dropped a knight into the Sunken City)', () => {
  it('are shut during a boss fight, in a PvP match and in the dream; open otherwise', () => {
    expect(portalsOpen({ bossFight: false, versus: false, dream: false })).toBe(true);
    expect(portalsOpen({ bossFight: true, versus: false, dream: false })).toBe(false);
    expect(portalsOpen({ bossFight: false, versus: true, dream: false })).toBe(false);
    expect(portalsOpen({ bossFight: false, versus: false, dream: true })).toBe(false);
  });
});

describe('what shuts them (review 2026-11-22: a scratched moon-snail, never angry, shut a portal)', () => {
  it('a living boss after this screen or a friend here, not a wounded passive one', async () => {
    const { shutsPortals } = await import('./Portals');
    expect(shutsPortals({ boss: true, aggro: true, alive: true, here: true })).toBe(true);
    expect(shutsPortals({ boss: true, aggro: false, alive: true, here: true })).toBe(false);
    expect(shutsPortals({ boss: true, aggro: true, alive: true, here: false })).toBe(false);
    expect(shutsPortals({ boss: false, aggro: true, alive: true, here: true })).toBe(false);
  });
});

describe('only while you fight (2026-11-22: the Lurker guards the Sunken City portal; walking in must still work)', () => {
  it('shut for a few seconds after this hero struck the boss, open to someone just running past it', async () => {
    const { fightingBoss, PORTAL_HOLD } = await import('./Portals');
    expect(fightingBoss(true, 1)).toBe(true);
    expect(fightingBoss(true, PORTAL_HOLD + 0.5)).toBe(false);
    expect(fightingBoss(false, 1)).toBe(false);
  });
});
