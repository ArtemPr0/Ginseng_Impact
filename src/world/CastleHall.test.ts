import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CASTLE_HALL, REALMS } from '../data/world';

// No GLB fetches or canvases in node.
const asked = vi.hoisted(() => ({ ids: [] as string[] }));
vi.mock('../models/ModelRig', () => ({ loadModelOrWarn: () => Promise.resolve(null), loadModel: (id: string) => { asked.ids.push(id); return Promise.resolve(null); }, ModelRig: class {}, yawToRotation: (y: number) => y }));
vi.mock('../render/Glow', () => ({ glowSprite: () => new Group(), glowTexture: () => null }));
vi.mock('../render/MoonFace', () => ({ faceMoon: () => ({ group: new Group(), ready: Promise.resolve(false), update: () => {}, tint: null }) }));

describe('the Moon Throne Hall inside the island castle', async () => {
  const { buildCastleHall, CASTLE_DOOR, CASTLE_GATE } = await import('./CastleHall');
  const { SINK } = await import('../data/world');
  const placed: Array<{ footprints: Array<{ kind: string; x: number; z: number; top: number; bottom?: number }> }> = [];
  const api = {
    group: new Group(), realm: () => {}, place: (l: never) => { placed.push(l); }, flora: () => {}, vfx: () => {}, h: () => 3, rnd: () => 0.5,
  };
  const teleport = vi.fn();
  const reward = vi.fn();
  const link: { owns?: () => boolean; worn?: () => boolean; challenge?: () => void; talk?: (n: never) => void } = {};
  let worn = false;
  const challenge = vi.fn();
  link.owns = () => worn;
  link.worn = () => worn;
  link.challenge = challenge;
  const doors = buildCastleHall(api as never, teleport, reward, () => 3, link as never);

  // The review of 2026-12-28: his fighting body has a file of its own now (his kick). Asked for only when he became
  // a fighter, he was nobody at the foot of his throne until it came down the wire, his first kick already winding up.
  it('asks for the body he fights in as the hall is built, his kick with it: it is there before he rises', () => {
    expect(asked.ids).toContain('throne-keeper');
  });

  it('seats him with his soles on the throne\'s step, behind its front edge by what his rise counts on', async () => {
    const { STEP } = await import('./ThroneKeeper');
    const { THRONE } = await import('./HallShell');
    const seat = (link as { seat?: { x: number; y: number; z: number } }).seat!;
    const tz = CASTLE_HALL.z - 6.6;
    expect(tz + THRONE.step.hd - seat.z).toBeCloseTo(STEP.front, 6);
    const step = placed.flatMap((l) => l.footprints ?? []).find((f) => f.kind === 'box' && Math.abs((f as { hd?: number }).hd! - THRONE.step.hd) < 1e-6 && Math.abs(f.z - tz) < 1e-6)!;
    expect(step).toBeDefined();
    expect(step.top - seat.y).toBeGreaterThan(0);
    expect(step.top - seat.y).toBeLessThan(0.08);
  });

  it('what is set down in it stands on the rock one sees there, a body\'s height over it (the review of 2026-12-26: set on the hand-made floor, a brazier\'s top was a 0.4 m step up from the bank it stood in, and a hero walked over it)', async () => {
    const { hallFloor } = await import('./HallShell');
    const { CONTROLLER } = await import('../player/CharacterController');
    const H = CASTLE_HALL;
    const at = hallFloor(H.x, H.y, H.z);
    const props = placed.flatMap((l) => l.footprints ?? []).filter((f) => f.kind === 'cyl' && (f as unknown as { r: number }).r < 1.5 && f.top < H.y + 6);
    expect(props.length).toBeGreaterThanOrEqual(6);
    for (const f of props) {
      const over = f.top - at(f.x, f.z);
      expect(over, `the thing at (${(f.x - H.x).toFixed(1)}, ${(f.z - H.z).toFixed(1)})`).toBeGreaterThan(CONTROLLER.stepHeight + 0.35);
      expect(over).toBeLessThan(2.2);
    }
  });

  it('is a realm of its own, indoors', () => {
    expect(REALMS).toContain(CASTLE_HALL);
    expect(CASTLE_HALL.indoors).toBe(true);
  });

  it('is entered with F at the castle\'s door, at the top of its stairs (it was at their foot, 6 m under the door: the playtest of 2026-11-13), and left by its own door back onto that landing', () => {
    const into = doors.find((d) => d.zone === null)!;
    expect(into.label()).toMatch(/castle/i);
    expect(Math.hypot(into.pos.x - CASTLE_DOOR.x, into.pos.z - CASTLE_DOOR.z)).toBeLessThan(0.01);
    expect(into.pos.y).toBeCloseTo(3 - SINK.castle + CASTLE_DOOR.rise, 6);
    expect(Math.hypot(CASTLE_DOOR.x - CASTLE_GATE.x, CASTLE_DOOR.z - CASTLE_GATE.z)).toBeGreaterThan(4);
    into.act();
    const [x, , z] = teleport.mock.calls[0] as number[];
    expect(Math.abs(x - CASTLE_HALL.x)).toBeLessThan(13);
    expect(Math.abs(z - CASTLE_HALL.z)).toBeLessThan(13);
    const out = doors.find((d) => d.zone === CASTLE_HALL.id && /leave/i.test(d.label() ?? ''))!;
    out.act();
    const [bx, by, bz] = teleport.mock.calls[1] as number[];
    expect(Math.hypot(bx - CASTLE_DOOR.x, bz - CASTLE_DOOR.z)).toBeLessThan(2);
    expect(by).toBeCloseTo(into.pos.y, 6);
    // (On its own landing, not a metre over the treads below it: the review.)
    const under = placed.flatMap((l) => l.footprints ?? []).filter((f) => f.kind === 'box' && Math.abs(f.x - bx) < 1.6 && Math.abs(f.z - bz) < 0.3);
    expect(under.length).toBeGreaterThan(0);
    expect(Math.max(...under.map((f) => f.top)) - by).toBeGreaterThan(-0.3);
  });

  it('climbs its stairs from the ground to the door by treads no higher than a step (one riser was 0.66 m: nobody could walk up)', () => {
    const treads = placed.flatMap((l) => l.footprints ?? []).filter((f) => f.kind === 'box' && Math.abs(f.x - CASTLE_DOOR.x) < 0.01 && f.z > CASTLE_DOOR.z - 0.01 && f.z < CASTLE_GATE.z + 0.5).sort((a, b) => b.z - a.z);
    expect(treads.length).toBeGreaterThan(5);
    expect(treads[0].top - 3).toBeLessThan(0.4);
    for (let i = 1; i < treads.length; i++) expect(treads[i].top - treads[i - 1].top).toBeLessThan(0.4);
    expect(treads.at(-1)!.top).toBeCloseTo(3 - SINK.castle + CASTLE_DOOR.rise, 6);
  });

  it("his crown is his skull's size (the playtest of 2026-12-26: it ringed his skull like a hoop at the heroes' 0.34 m)", async () => {
    const { KEEPER_CROWN } = await import('./Crown');
    const { MODELS } = await import('../data/models');
    const crown = (placed as unknown as Array<{ root?: Group }>).find((l) => l.root?.name === 'lm:giant-crown')!;
    expect(crown).toBeDefined();
    // (The model is 0.649 m across its points at 0.4 m tall.)
    expect(crown.root!.scale.x * 0.649 * (MODELS['giant-crown'].height / 0.4)).toBeCloseTo(KEEPER_CROWN.width, 5);
  });

  it('has Sir Bonesworth on the throne: F talks to him; asked for his crown, he rises to fight for it (2026-11-22)', () => {
    const throne = doors.find((d) => /bonesworth/i.test(d.label() ?? ''))!;
    expect(throne.zone).toBe(CASTLE_HALL.id);
    expect(throne.label()).toMatch(/talk/i);
    let node: { choices: Array<{ label: string; run?: () => unknown }> } | null = null;
    link.talk = (n: typeof node) => { node = n; };
    throne.act();
    expect(node).not.toBeNull();
    expect(challenge).not.toHaveBeenCalled();
    node!.choices.find((c) => /crown/i.test(c.label))!.run!();
    expect(reward).toHaveBeenCalledWith('keeper', "You're gonna have to take it from me.");
    expect(challenge).toHaveBeenCalledTimes(1);
    // (Risen and fighting: the throne asks nothing of you.)
    expect(throne.label()).toBeNull();
  });

  it('lets a hero wearing his crown sit on the throne, and the throne answers', async () => {
    const { buildCastleHall: build } = await import('./CastleHall');
    worn = true;
    const again = build(api as never, teleport, reward, () => 3, link as never);
    const throne = again.find((d) => /throne/i.test(d.label() ?? ''))!;
    expect(throne.label()).toMatch(/sit/i);
    throne.act();
    expect(reward).toHaveBeenCalledWith('throne', expect.any(String));
    expect(throne.label()).toBeNull(); // spent for a while
    worn = false;
  });

  it('has a floor, walls and a vault, and its pillars stand solid', () => {
    const all = placed.flatMap((l) => l.footprints ?? []);
    expect(all.some((f) => f.kind === 'box' && f.top === CASTLE_HALL.y)).toBe(true);
    expect(all.filter((f) => f.kind === 'cyl').length).toBeGreaterThanOrEqual(16);
  });
});
