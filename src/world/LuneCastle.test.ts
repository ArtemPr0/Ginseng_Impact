import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ANCHORS, GALAXY, LUNE_CASTLE, REALMS, realmAt } from '../data/world';

// No GLB fetches or canvases in node.
vi.mock('../models/ModelRig', () => ({ loadModelOrWarn: () => Promise.resolve(null), ModelRig: class {}, yawToRotation: (y: number) => y }));
vi.mock('../render/Glow', () => ({ glowSprite: () => new Group(), glowTexture: () => null }));

/**
 * Yung Lune's throne room inside the Lune Quarter's moonsap castle (playtest 2026-11-20: "i need you to be able to
 * click F and enter the lean castle that has lean river next to it ... create something inside the castle. Maybe put
 * yung lean in there and instead of having yung lean where he currently is, put someone else in there").
 */
describe('the moonsap castle\'s throne room', async () => {
  const { buildLuneCastle, LUNE_CASTLE_DOOR } = await import('./LuneCastle');
  const placed: Array<{ footprints?: Array<{ kind: string; x: number; z: number; top: number; bottom?: number }> }> = [];
  const api = { group: new Group(), realm: () => {}, place: (l: never) => { placed.push(l); }, flora: () => {}, vfx: () => {}, h: () => 3, rnd: () => 0.5 };
  const teleport = vi.fn();
  const doors = buildLuneCastle(api as never, teleport);
  const all = placed.flatMap((l) => l.footprints ?? []);

  it('what is set down in it stands on the rock one sees there, a body\'s height over it (the review of 2026-12-26: set on the hand-made floor, a brazier\'s top was a 0.4 m step up from the bank it stood in, and a hero walked over it)', async () => {
    const { hallFloor } = await import('./HallShell');
    const { CONTROLLER } = await import('../player/CharacterController');
    const H = LUNE_CASTLE;
    const at = hallFloor(H.x, H.y, H.z);
    const props = all.filter((f) => f.kind === 'cyl' && (f as unknown as { r: number }).r < 1.5 && f.top < H.y + 6);
    expect(props.length).toBeGreaterThanOrEqual(6);
    for (const f of props) {
      const over = f.top - at(f.x, f.z);
      expect(over, `the thing at (${(f.x - H.x).toFixed(1)}, ${(f.z - H.z).toFixed(1)})`).toBeGreaterThan(CONTROLLER.stepHeight + 0.35);
      expect(over).toBeLessThan(2.2);
    }
  });

  it('is a realm of its own, indoors', () => {
    expect(REALMS).toContain(LUNE_CASTLE);
    expect(LUNE_CASTLE.indoors).toBe(true);
    expect(LUNE_CASTLE.ownSky).toBe(true);
  });

  it('is entered with F on the castle\'s front landing, between its two falls, and left by its own door back onto it', () => {
    const into = doors.find((d) => d.zone === GALAXY.id)!;
    expect(into.label()).toMatch(/castle/i);
    expect(Math.hypot(into.pos.x - LUNE_CASTLE_DOOR.x, into.pos.z - LUNE_CASTLE_DOOR.z)).toBeLessThan(0.01);
    expect(into.pos.y).toBeCloseTo(LUNE_CASTLE_DOOR.y, 6);
    into.act();
    const [x, , z] = teleport.mock.calls[0] as number[];
    expect(realmAt(x, z, null)?.id).toBe(LUNE_CASTLE.id);
    const out = doors.find((d) => d.zone === LUNE_CASTLE.id && /leave/i.test(d.label() ?? ''))!;
    out.act();
    const [bx, by, bz] = teleport.mock.calls[1] as number[];
    expect(Math.hypot(bx - LUNE_CASTLE_DOOR.x, bz - LUNE_CASTLE_DOOR.z)).toBeLessThan(2);
    expect(by).toBeCloseTo(LUNE_CASTLE_DOOR.y, 6);
  });

  it('has a floor, walls and a vault, and its pillars stand solid', () => {
    expect(all.some((f) => f.kind === 'box' && f.top === LUNE_CASTLE.y)).toBe(true);
    expect(all.filter((f) => f.kind === 'box' && f.top >= LUNE_CASTLE.y + 50 && f.bottom === undefined).length).toBeGreaterThanOrEqual(4);
    expect(all.some((f) => f.kind === 'box' && f.bottom !== undefined && f.bottom > LUNE_CASTLE.y + 5)).toBe(true);
    expect(all.filter((f) => f.kind === 'cyl').length).toBeGreaterThanOrEqual(16);
  });

  it('Yung Lune sits on its throne now, and the Galaxy King has his river hall back', () => {
    const lune = ANCHORS.yunglean;
    expect(realmAt(lune.x, lune.z, null)?.id).toBe(LUNE_CASTLE.id);
    const king = ANCHORS['galaxy-king'];
    expect(king).toBeDefined();
    expect(realmAt(king.x, king.z, null)?.id).toBe(GALAXY.id);
    // (On the hall's marble throne, where Yung Lune sat.)
    expect(Math.hypot(king.x - 1000, king.z + 47.15)).toBeLessThan(0.5);
  });
});
