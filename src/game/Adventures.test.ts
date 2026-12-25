import { Group, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ENEMY_DEFS } from '../data/enemies';
import { CASTLE_HALL, DREAM, DREAM_TERRACE, GRAVE_RING, GRAVEYARD, LAYOUT, LUNE_CASTLE } from '../data/world';
import { VOICES } from '../data/voices';
import type { Npc } from '../world/NPCs';
import { RISE, ThroneKeeper } from '../world/ThroneKeeper';
import { Adventures, DREAM_SECONDS, type AdventureDeps } from './Adventures';
import type { DialogueNode } from './Dialogue';
import { Events } from './Events';
import type { Story } from './Story';

// No GLB fetches in node: the sack's model stays unloaded.
vi.mock('../models/ModelRig', () => ({ loadModelOrWarn: () => Promise.resolve(null), ModelRig: class {} }));

/** A stand-in NPC at (x, z), talked to within `talkRange` metres (as main.ts measures it). */
function npc(id: string, x: number, z: number, talkRange = 4.2): Npc {
  return { def: { id, name: id }, pos: new Vector3(x, 0, z), yaw: 0, hidden: false, talkRange, object: new Group() } as unknown as Npc;
}

/** Yung Lune off his throne, as the fight hands him back: alive until the test says otherwise. */
interface FakeBoss { alive: boolean; returning: boolean; riseFromGrave: (s: number) => void }

/** The hero at the origin, among `npcs` and doors (`range` 3 m) in their zones. */
function setup(npcs: Npc[], doors: Array<{ x: number; z: number; zone: string | null; label: string }> = [], events?: Events) {
  const seat = { root: new Group() };
  const world = {
    npcs,
    interactables: doors.map((d) => ({ pos: new Vector3(d.x, 0, d.z), range: 3, zone: d.zone, label: () => d.label, act: () => {} })),
    heights: { heightAt: () => 0 },
    seatOf: (id: string) => (id === 'croak' ? seat : undefined),
    moveNpcToZone: vi.fn(),
    crown: { keeper: new ThroneKeeper(), seat: { x: CASTLE_HALL.x, y: 1, z: CASTLE_HALL.z - 9 }, fighter: null as unknown, rose: vi.fn() },
  };
  const quiet = () => {};
  const bag: string[] = [];
  const inventory = {
    shards: 0,
    add: (id: string) => { bag.push(id); },
    has: (id: string) => bag.includes(id),
    remove: (id: string) => { const i = bag.indexOf(id); if (i >= 0) bag.splice(i, 1); return i >= 0; },
    spend: (n: number) => { if (inventory.shards < n) return false; inventory.shards -= n; return true; },
  };
  const boss: FakeBoss = { alive: true, returning: false, riseFromGrave: vi.fn() };
  const fight = { spawnBoss: vi.fn(() => boss), despawn: vi.fn(), find: vi.fn((kind: string) => (kind === 'throne-keeper' ? boss : null)) };
  const teleport = vi.fn((x: number, y: number, z: number, _yaw: number, _name?: string) => { (deps.controller.pos as unknown as Vector3).set(x, y, z); });
  const deps = {
    controller: { pos: new Vector3(0, 0, 0), yaw: 0, vel: new Vector3(), mode: 'ground', drainScale: 1 },
    world,
    hud: { announce: quiet, setQuests: quiet, setTimer: quiet },
    audio: { coins: quiet, loot: quiet, voice: () => Promise.resolve(0), slurp: quiet, cast: quiet, footstep: quiet },
    inventory,
    teleport,
    activeRig: () => ({ root: new Group() }),
    debuffs: () => [],
    fight,
    events,
  } as unknown as AdventureDeps;
  return { a: new Adventures(deps), world, seat, inventory, bag, boss, fight, teleport, controller: deps.controller as unknown as { pos: Vector3 } };
}

/** Croak into the sack the way the books do it: Brother Croak's 'In you go.' runs the dialogue world's bag-croak. */
function bag(a: Adventures): void {
  a.quests.step('croak', 'active', a.wallet);
  a.dw.bagCroak();
  expect(a.quests.stage('croak')).toBe('bagged');
}

const FAR_KING = npc('frogking', -54, -26);

describe('F with Croak in the sack', () => {
  it('lets a door in reach win over putting the sack down', () => {
    const { a } = setup([npc('croak', 50, 50), FAR_KING], [{ x: 1, z: 0, zone: null, label: 'Open the door' }]);
    bag(a);
    expect(a.interact(null)?.label).toBe('Open the door');
  });

  it('gives way to someone in talking range (main.ts then offers the talk)', () => {
    const { a } = setup([npc('croak', 50, 50), FAR_KING, npc('brother', 2, 0)]);
    bag(a);
    expect(a.interact(null)).toBeNull();
  });

  it('puts the sack down where nothing else is in reach', () => {
    const { a } = setup([npc('croak', 50, 50), FAR_KING, npc('brother', 20, 0)], [{ x: 1, z: 0, zone: 'galaxy', label: 'Open the door' }]);
    bag(a);
    expect(a.interact(null)?.label).toBe('Put the sack down');
  });

  it('puts the sack down by the Frog King whatever else is near', () => {
    const { a } = setup([npc('croak', 50, 50), npc('frogking', 6, 0), npc('brother', 2, 0)], [{ x: 1, z: 0, zone: null, label: 'Open the door' }]);
    bag(a);
    expect(a.interact(null)?.label).toBe('Put the sack down');
  });
});

describe('Croak out of the sack', () => {
  it('hides his seat while he is carried and sits him on it in the zone he is put down in', () => {
    const croak = npc('croak', 50, 50);
    const { a, world, seat } = setup([croak, FAR_KING]);
    bag(a);
    expect(croak.hidden).toBe(true);
    expect(seat.root.visible).toBe(false);
    a.interact('galaxy')!.act();
    expect(a.quests.stage('croak')).toBe('active');
    expect(croak.hidden).toBe(false);
    expect(seat.root.visible).toBe(true);
    expect(world.moveNpcToZone).toHaveBeenCalledWith(croak, 'galaxy');
  });

  it('tells the session when Croak goes into the sack and where he climbs out (co-op, 2026-11-21)', () => {
    const croak = npc('croak', 50, 50);
    const { a } = setup([croak, FAR_KING]);
    const sent: Array<{ k: string; st: string; at?: number[] }> = [];
    a.onWorldEvent = (k, st, at) => sent.push({ k, st, at });
    bag(a);
    a.interact('galaxy')!.act();
    expect(sent[0]).toEqual({ k: 'croak', st: 'bagged', at: undefined });
    expect(sent[1].k).toBe('croak');
    expect(sent[1].st).toBe('out');
    expect(sent[1].at).toEqual([croak.pos.x, croak.pos.y, croak.pos.z, croak.yaw]);
  });

  it('hides Croak while a friend carries him and sits him where they put him down, without touching this quest', () => {
    const croak = npc('croak', 50, 50);
    const { a, world, seat } = setup([croak, FAR_KING]);
    a.quests.step('croak', 'active', a.wallet);
    a.worldEvent('croak', 'bagged', undefined, null);
    expect(croak.hidden).toBe(true);
    expect(seat.root.visible).toBe(false);
    expect(a.quests.stage('croak')).toBe('active');
    a.worldEvent('croak', 'out', [7, 1, 8, 2], 'galaxy');
    expect(croak.hidden).toBe(false);
    expect([croak.pos.x, croak.pos.y, croak.pos.z, croak.yaw]).toEqual([7, 1, 8, 2]);
    expect(seat.root.visible).toBe(true);
    expect(world.moveNpcToZone).toHaveBeenCalledWith(croak, 'galaxy');
    expect(a.quests.stage('croak')).toBe('active');
  });

  it('never hides the Croak in your own sack for a friend\'s event', () => {
    const croak = npc('croak', 50, 50);
    const { a } = setup([croak, FAR_KING]);
    bag(a);
    a.worldEvent('croak', 'out', [7, 1, 8, 2], null);
    expect(croak.hidden).toBe(true);
  });

  it('is home when the sack goes down by his father', () => {
    const croak = npc('croak', 50, 50);
    const { a } = setup([croak, npc('frogking', 6, 0)]);
    bag(a);
    a.interact(null)!.act();
    expect(a.quests.stage('croak')).toBe('returned');
  });

  it('is out of the world with his boulder after loading a save that has him in the sack, and back after one that has not', () => {
    const croak = npc('croak', 50, 50);
    const { a, seat } = setup([croak, FAR_KING]);
    a.quests.restore({ croak: 'bagged' });
    a.restored();
    expect(croak.hidden).toBe(true);
    expect(croak.object.visible).toBe(false);
    expect(seat.root.visible).toBe(false);
    a.quests.restore({ croak: 'active' });
    a.restored();
    expect(croak.hidden).toBe(false);
    expect(croak.object.visible).toBe(true);
    expect(seat.root.visible).toBe(true);
  });

  it('bags nobody unless his father has asked (the graph\'s step from active only)', () => {
    const croak = npc('croak', 50, 50);
    const { a, seat } = setup([croak, FAR_KING]);
    a.dw.bagCroak();
    expect(a.quests.stage('croak')).toBe('none');
    expect(croak.hidden).toBe(false);
    expect(seat.root.visible).toBe(true);
  });
});

describe('The quests the adventures move', () => {
  it('wakes from the dream into trip done, and never takes the slain god back', () => {
    const { a } = setup([]);
    a.dw.lick();
    expect(a.dreamLeft).toBeGreaterThan(0);
    a.wake();
    expect(a.quests.stage('trip')).toBe('done');
    a.quests.kill('dmt-entity');
    expect(a.quests.stage('trip')).toBe('god');
    a.wake();
    expect(a.quests.stage('trip')).toBe('god');
  });

  it('pays the Frog God\'s eye into the bag once (the graph gives it; he no longer drops it)', () => {
    const { a, bag: items } = setup([]);
    a.quests.kill('dmt-entity');
    a.quests.kill('dmt-entity');
    expect(items).toEqual(['third-eye']);
    expect(ENEMY_DEFS['dmt-entity'].drops?.map((d) => d.itemId)).not.toContain('third-eye');
  });

  it('picks the lost sound up into the bag, moving the quest and telling the bus', () => {
    const events = new Events();
    const loot: string[] = [];
    events.on('loot', (e) => loot.push(e.item));
    const { a, bag: items } = setup([], [], events);
    a.foundSound();
    expect(items).toEqual([]); // not before Yung Lune asked
    a.quests.step('sound', 'active', a.wallet);
    a.foundSound();
    expect(a.quests.stage('sound')).toBe('found');
    expect(items).toEqual(['mist-blade', 'lost-sound']);
    expect(loot).toEqual(['lost-sound']);
  });

  it("pays Yung Lune's purse once, whether his death or the fight's end comes first", () => {
    const { a, inventory, boss, fight } = setup([npc('yunglean', 1000, -74)]);
    a.dw.challengeKing();
    expect(fight.spawnBoss).toHaveBeenCalledTimes(1);
    boss.alive = false;
    a.quests.kill('rift-king'); // his death: the graph's 'crown' trigger pays
    expect(inventory.shards).toBe(600);
    a.update(3); // the fight ends: the same step again, for nothing
    expect(fight.despawn).toHaveBeenCalledTimes(1);
    expect(a.quests.stage('crown')).toBe('done');
    expect(inventory.shards).toBe(600);
    // A second win pays nothing.
    boss.alive = true;
    a.dw.challengeKing();
    boss.alive = false;
    a.quests.kill('rift-king');
    a.update(3);
    expect(inventory.shards).toBe(600);
  });

  it('pays the purse at the fight\'s end when nobody told the quests of his death', () => {
    const { a, inventory, boss } = setup([npc('yunglean', 1000, -74)]);
    a.dw.challengeKing();
    boss.alive = false;
    a.update(3);
    expect(a.quests.stage('crown')).toBe('done');
    expect(inventory.shards).toBe(600);
  });
});

describe('Talking', () => {
  it('talks through the Story once one is attached, and only to the rowers without one', () => {
    const { a } = setup([]);
    expect(a.talk('king')).toBeNull();
    expect(a.talk('rowers')?.line).toBe(VOICES['rower-offer'].text);
    const node: DialogueNode = { line: 'Kneel or do not.', choices: [] };
    const open = vi.fn((id: string) => (id === 'king' ? node : null));
    a.story = { open } as unknown as Story;
    expect(a.talk('king')).toBe(node);
    expect(open).toHaveBeenCalledWith('king');
  });
});

describe('What the adventures announce', () => {
  it('puts the lick, the rowers\' ale and every quest step on the bus', () => {
    const events = new Events();
    const feats: string[] = [];
    const steps: string[] = [];
    events.on('feat', (e) => feats.push(e.what));
    events.on('quest', (e) => steps.push(`${e.id}:${e.stage}`));
    const { a } = setup([npc('frogking', 2, 0)], [], events);
    a.dw.lick();
    a.wake();
    a.talk('rowers')!.choices.find((c) => c.label === 'Hell yeah!')!.run!();
    expect(feats).toEqual(['lick', 'ale']);
    expect(steps).toEqual(['trip:done']);
    expect(a.aleLeft).toBeGreaterThan(0);
  });

  it('stays quiet without a bus', () => {
    const { a } = setup([npc('frogking', 2, 0)]);
    expect(() => a.talk('rowers')!.choices.find((c) => c.label === 'Hell yeah!')!.run!()).not.toThrow();
    expect(() => { a.dw.lick(); a.wake(); }).not.toThrow();
    expect(a.aleLeft).toBeGreaterThan(0);
  });

  describe('the candle ring in the Alley of Graves', () => {
    const into = (a: Adventures, x: number, z: number) => { (a as unknown as { d: { controller: { pos: Vector3 } } }).d.controller.pos.set(x, 0, z); a.update(0.1); };

    it('raises the Grave Cyclops out of the ground when you step into it, once while he lives', () => {
      const { a, fight, boss } = setup([]);
      into(a, GRAVE_RING.x + 20, GRAVE_RING.z); // elsewhere in the alley: nothing
      expect(fight.spawnBoss).not.toHaveBeenCalled();
      into(a, GRAVE_RING.x + 0.5, GRAVE_RING.z);
      expect(fight.spawnBoss).toHaveBeenCalledTimes(1);
      const [kind, x, z] = fight.spawnBoss.mock.calls[0] as unknown as [string, number, number];
      expect(kind).toBe('cyclops-lord');
      // Up the alley ahead of the ring, clear of it and of his own reach (he is 7 m tall).
      expect(Math.hypot(x - GRAVE_RING.x, z - GRAVE_RING.z)).toBeGreaterThan(10);
      expect(Math.hypot(x - GRAVEYARD.x, z - GRAVEYARD.z)).toBeLessThan(GRAVEYARD.radius - 20);
      expect(boss.riseFromGrave).toHaveBeenCalled();
      into(a, GRAVE_RING.x, GRAVE_RING.z);
      expect(fight.spawnBoss).toHaveBeenCalledTimes(1);
    });

    it('takes him back once he is beaten, and the ring raises him again only after he has rested five minutes', () => {
      const { a, fight, boss } = setup([]);
      into(a, GRAVE_RING.x, GRAVE_RING.z);
      boss.alive = false;
      a.update(3);
      expect(fight.despawn).toHaveBeenCalledTimes(1);
      into(a, GRAVE_RING.x, GRAVE_RING.z); // still standing in it: no second cyclops
      expect(fight.spawnBoss).toHaveBeenCalledTimes(1);
      into(a, GRAVE_RING.x + 6, GRAVE_RING.z);
      boss.alive = true;
      into(a, GRAVE_RING.x, GRAVE_RING.z); // straight back in: the candles are still cold
      expect(fight.spawnBoss).toHaveBeenCalledTimes(1);
      into(a, GRAVE_RING.x + 6, GRAVE_RING.z);
      a.update(300);
      into(a, GRAVE_RING.x, GRAVE_RING.z);
      expect(fight.spawnBoss).toHaveBeenCalledTimes(2);
    });

    it('rises again at once if you left before beating him', () => {
      const { a, fight } = setup([]);
      into(a, GRAVE_RING.x, GRAVE_RING.z);
      into(a, 0, 0);
      into(a, GRAVE_RING.x, GRAVE_RING.z);
      expect(fight.spawnBoss).toHaveBeenCalledTimes(2);
    });

    it('sends him back under when you leave the alley', () => {
      const { a, fight } = setup([]);
      into(a, GRAVE_RING.x, GRAVE_RING.z);
      into(a, 0, 0); // home on the island
      expect(fight.despawn).toHaveBeenCalledTimes(1);
    });
  });
});

describe('the Frog King\'s dream (the playtest of 2026-11-21: five minutes in it, no clock, never sent back)', () => {
  it('opens on the sunflower terrace at the top of the stepping stones, facing down them', () => {
    const { a, teleport } = setup([FAR_KING]);
    a.dw.lick();
    const [x, y, z, yaw] = teleport.mock.calls.at(-1)!;
    expect(Math.hypot(x - DREAM_TERRACE.x, z - DREAM_TERRACE.z)).toBeLessThan(DREAM_TERRACE.r - 2);
    expect(y).toBeCloseTo(DREAM_TERRACE.top, 0);
    // (Down the stair: toward the dream's middle, where the stones come down to.)
    const toMiddle = Math.atan2(DREAM.z - z, DREAM.x - x);
    expect(Math.abs(Math.atan2(Math.sin(yaw - toMiddle), Math.cos(yaw - toMiddle)))).toBeLessThan(0.8);
    expect(a.dreamLeft).toBe(DREAM_SECONDS);
  });

  it('gives anyone in the dream without a clock one (followed a friend in, came back after a reload), and wakes them when it runs out', () => {
    const { a, controller, teleport } = setup([FAR_KING]);
    controller.pos.set(DREAM.x, 1, DREAM.z);
    a.update(0.1);
    expect(a.dreamLeft).toBeGreaterThan(DREAM_SECONDS - 1);
    for (let t = 0; t < DREAM_SECONDS + 2; t += 1) a.update(1);
    expect(a.dreamLeft).toBe(0);
    const [x, , z] = teleport.mock.calls.at(-1)!;
    expect(Math.hypot(x - LAYOUT.frog.x, z - LAYOUT.frog.z)).toBeLessThan(6);
  });

  it('a friend\'s clock comes in with you: you wake together', () => {
    const { a, controller } = setup([FAR_KING]);
    a.dreamClock = () => 75;
    controller.pos.set(DREAM.x, 1, DREAM.z);
    a.update(0.1);
    expect(a.dreamLeft).toBeCloseTo(75, 0);
  });

  it('starts no clock outside the dream', () => {
    const { a } = setup([FAR_KING]);
    a.update(1);
    expect(a.dreamLeft).toBe(0);
  });
});

describe('bosses in co-op: the host raises them for whoever stands there (the playtest of 2026-11-21)', () => {
  const far = { x: 0, z: 40 };
  it('a guest in the candle ring raises nothing here (the host does, and its boss comes over the wire)', () => {
    const { a, fight, controller } = setup([]);
    a.guest = () => true;
    controller.pos.set(GRAVE_RING.x, 0, GRAVE_RING.z);
    a.update(0.1);
    expect(fight.spawnBoss).not.toHaveBeenCalled();
  });

  it('the host raises the Grave Cyclops when a friend steps into the ring, and keeps him while a friend is in the alley', () => {
    const { a, fight, controller } = setup([]);
    let friend: { x: number; z: number } = { x: GRAVE_RING.x + 30, z: GRAVE_RING.z };
    a.guest = () => false;
    a.players = () => [controller.pos, friend];
    controller.pos.set(far.x, 0, far.z);
    a.update(0.1);
    expect(fight.spawnBoss).not.toHaveBeenCalled();
    friend = { x: GRAVE_RING.x + 0.5, z: GRAVE_RING.z };
    a.update(0.1);
    expect(fight.spawnBoss).toHaveBeenCalledTimes(1);
    a.update(1);
    expect(fight.despawn).not.toHaveBeenCalled();
    friend = { x: far.x, z: far.z };
    a.update(0.1);
    expect(fight.despawn).toHaveBeenCalledTimes(1);
  });

  it('a guest\'s challenge to Yung Lune goes to the host, who raises him; every screen sees him leave the throne and sit back', () => {
    const sent: string[] = [];
    const g = setup([npc('yunglean', 1000, -74)]);
    g.a.guest = () => true;
    g.a.onWorldEvent = (k, st) => { sent.push(`${k}:${st}`); };
    g.a.dw.challengeKing();
    expect(g.fight.spawnBoss).not.toHaveBeenCalled();
    expect(sent).toEqual(['lune:challenge']);

    const h = setup([npc('yunglean', 1000, -74)]);
    const fromHost: string[] = [];
    h.a.guest = () => false;
    h.a.onWorldEvent = (k, st) => { fromHost.push(`${k}:${st}`); };
    h.a.players = () => [h.controller.pos, { x: LUNE_CASTLE.x + 3, z: LUNE_CASTLE.z }];
    h.a.worldEvent('lune', 'challenge', undefined, null);
    expect(h.fight.spawnBoss).toHaveBeenCalledTimes(1);
    expect(fromHost).toEqual(['lune:up']);
    // (The host is far away; the friend in the throne room keeps the fight going.)
    h.a.update(0.5);
    expect(h.fight.despawn).not.toHaveBeenCalled();
    h.boss.alive = false;
    h.a.update(3);
    expect(fromHost).toEqual(['lune:up', 'lune:beaten']);

    const king = g.world.npcs.find((n) => n.def.id === 'yunglean')!;
    g.a.worldEvent('lune', 'up', undefined, null);
    expect(king.hidden).toBe(true);
    g.controller.pos.set(LUNE_CASTLE.x + 3, 0, LUNE_CASTLE.z);
    g.a.worldEvent('lune', 'beaten', undefined, null);
    expect(king.hidden).toBe(false);
    expect(g.a.quests.stage('crown')).toBe('done');
  });
});

describe('a river boat for two (co-op, 2026-11-21)', () => {
  function boat() {
    const root = new Group();
    root.position.set(10, 1, 20);
    root.updateMatrixWorld(true);
    return { root, rowers: [] } as unknown as import('../world/World').Boat;
  }
  it('the first aboard stands in the bow; a friend climbing in after takes the stern', () => {
    const { a, controller } = setup([]);
    const b = boat();
    const bow = a.boatSeats(b)[0];
    a.players = () => [controller.pos, { x: bow.x, z: bow.z }];
    a.board(b);
    a.pinToBoat();
    const stern = a.boatSeats(b)[1];
    expect(Math.hypot(controller.pos.x - stern.x, controller.pos.z - stern.z)).toBeLessThan(0.01);
    expect(Math.hypot(bow.x - stern.x, bow.z - stern.z)).toBeGreaterThan(2);
  });
  it('alone, the bow', () => {
    const { a, controller } = setup([]);
    const b = boat();
    a.board(b);
    a.pinToBoat();
    const bow = a.boatSeats(b)[0];
    expect(Math.hypot(controller.pos.x - bow.x, controller.pos.z - bow.z)).toBeLessThan(0.01);
  });
});

describe('Sir Bonesworth defends his throne (round 2 of the co-op playtest, 2026-11-21)', () => {
  const inHall = (c: { pos: Vector3 }) => c.pos.set(CASTLE_HALL.x, 0, CASTLE_HALL.z);

  it('rises off the throne (the rise plays first), then fights as a real enemy in front of it, once; a heap of bones when beaten, then sits again', () => {
    const { a, world, fight, boss, controller } = setup([]);
    inHall(controller);
    a.challengeKeeper();
    a.challengeKeeper();
    // (The playtest of 2026-11-22: he gets up "in a really cool way" before he is an enemy.)
    expect(world.crown.keeper.state).toBe('rising');
    expect(world.crown.rose).toHaveBeenCalled();
    expect(fight.spawnBoss).not.toHaveBeenCalled();
    world.crown.keeper.tick(RISE.len);
    a.update(0.1);
    a.update(0.1);
    expect(fight.spawnBoss).toHaveBeenCalledTimes(1);
    const [kind, x, z] = (fight.spawnBoss.mock.calls[0] as unknown) as [string, number, number];
    expect(kind).toBe('throne-keeper');
    expect(Math.hypot(x - world.crown.seat.x, z - world.crown.seat.z)).toBeLessThan(2);
    expect(world.crown.keeper.state).toBe('up');
    expect(world.crown.fighter).toBe(boss);
    boss.alive = false;
    a.update(0.1);
    expect(world.crown.keeper.state).toBe('beaten');
    a.update(5);
    expect(fight.despawn).toHaveBeenCalledTimes(1);
    expect(world.crown.keeper.state).toBe('seated');
    expect(world.crown.fighter).toBeNull();
  });

  it('the rise runs on its own clock, wherever the host is (review of v15.5: it ticked only inside the hall)', () => {
    const { a, world, fight, controller } = setup([]);
    inHall(controller);
    a.challengeKeeper();
    for (let t = 0; t < RISE.len + 0.3; t += 0.1) a.update(0.1);
    expect(fight.spawnBoss).toHaveBeenCalledTimes(1);
    expect(world.crown.keeper.state).toBe('up');
  });

  it('his crown once lost, he never rises again, and the host tells late joiners (review of v15.5)', () => {
    const { a, world, fight, controller } = setup([]);
    inHall(controller);
    world.crown.keeper.loseCrown();
    a.challengeKeeper();
    expect(world.crown.keeper.state).toBe('seated');
    expect(fight.spawnBoss).not.toHaveBeenCalled();
    // A guest told by the host.
    const g = setup([]);
    g.a.guest = () => true;
    g.a.worldEvent('keeper', 'lost', undefined, null);
    expect(g.world.crown.keeper.crownLost).toBe(true);
  });

  it('a fight everyone walked out of ends: he sits back down', () => {
    const { a, world, fight, controller } = setup([]);
    inHall(controller);
    a.challengeKeeper();
    world.crown.keeper.tick(RISE.len);
    a.update(0.1);
    controller.pos.set(0, 0, 0);
    a.update(0.1);
    expect(fight.despawn).toHaveBeenCalledTimes(1);
    expect(world.crown.keeper.state).toBe('seated');
  });

  it('co-op: a guest asks the host, who raises him; the host\'s word moves the keeper on every screen', () => {
    const { a, world, fight, controller, boss } = setup([]);
    inHall(controller);
    const sent: string[] = [];
    a.onWorldEvent = (k, st) => { sent.push(`${k} ${st}`); };
    a.guest = () => true;
    // (Asking moves nothing here until the host says he is up: a lost ask leaves the throne askable.)
    a.challengeKeeper();
    expect(world.crown.keeper.state).toBe('seated');
    expect(fight.spawnBoss).not.toHaveBeenCalled();
    expect(sent).toEqual(['keeper challenge']);
    // The host's rise plays here too, then his word that the fight is on.
    a.worldEvent('keeper', 'rise', undefined, null);
    expect(world.crown.keeper.state).toBe('rising');
    expect(world.crown.rose).toHaveBeenCalled();
    a.worldEvent('keeper', 'up', undefined, null);
    expect(world.crown.keeper.state).toBe('up');
    // (His crown rides on the host's enemy as this screen has it.)
    a.update(0.1);
    expect(world.crown.fighter).toBe(boss);
    a.worldEvent('keeper', 'beaten', undefined, null);
    expect(world.crown.keeper.state).toBe('beaten');
    a.worldEvent('keeper', 'seated', undefined, null);
    expect(world.crown.keeper.state).toBe('seated');
  });

  it('the host raises him for a guest\'s challenge and tells everyone', () => {
    const { a, world, fight, controller } = setup([]);
    inHall(controller);
    const sent: string[] = [];
    a.onWorldEvent = (k, st) => { sent.push(`${k} ${st}`); };
    a.guest = () => false;
    a.worldEvent('keeper', 'challenge', undefined, null);
    expect(sent).toEqual(['keeper rise']);
    world.crown.keeper.tick(RISE.len);
    a.update(0.1);
    expect(fight.spawnBoss).toHaveBeenCalledTimes(1);
    expect(sent).toEqual(['keeper rise', 'keeper up']);
  });
});

describe('an event\'s row on the tracker (the typo wave)', () => {
  it('stands over the quests while the event gives one, and goes with it', () => {
    const { a } = setup([]);
    const setQuests = vi.fn();
    (a as unknown as { d: { hud: { setQuests: unknown } } }).d.hud.setQuests = setQuests;
    a.quests.step('croak', 'active', a.wallet);
    a.update(0.016);
    const quests = setQuests.mock.calls.at(-1)![0] as Array<{ title: string }>;
    expect(quests.length).toBeGreaterThan(0);
    a.tracked = () => [{ title: 'The typo wave', objective: 'Wave 1 of 3 · 5 left' }];
    a.update(0.016);
    expect(setQuests.mock.calls.at(-1)![0]).toEqual([{ title: 'The typo wave', objective: 'Wave 1 of 3 · 5 left' }, ...quests]);
    a.tracked = () => [];
    a.update(0.016);
    expect(setQuests.mock.calls.at(-1)![0]).toEqual(quests);
  });
});
