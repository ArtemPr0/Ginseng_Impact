/**
 * One host and guests on a loopback wire (80 ms each way), each with its own NetGame over a fake game: the routes a
 * real session takes, end to end (poses, a guest's blow on a host mob, the kill coming back, a mob's blow on a guest,
 * PvP blows through the host with team rules, throws, deaths into the match, revives, the host leaving).
 */
import { describe, expect, it } from 'vitest';
import type { Enemy } from '../combat/Enemy';
import { LoopbackHub } from './Transport';
import { Session } from './Session';
import { MOBS_PER_MSG, NetGame, REVIVE_HOLD, REVIVE_KEY, type LocalPose, type NetWorld } from './NetGame';
import { ENEMY_SPAWNS } from '../data/enemies';
import { ASCII } from '../data/world';
import { TYPO_CAP, WAVES } from '../game/TypoWave';
import { GEAR } from './Protocol';
import type { GameMode } from './Protocol';

type Pt = { x: number; y: number; z: number };

function fakeMob(netId: number, x: number, z: number, hp = 100): Enemy {
  return {
    netId, rival: -1, pos: { x, y: 0, z }, yaw: 0, hp, aura: null, held: false, lost: new Set<string>(), summoned: false,
    brain: { state: 'idle' }, def: { kind: 'ghoul', boss: false, maxHp: 100 }, alive: true,
    netDrive(this: Enemy & { alive: boolean }, nx: number, ny: number, nz: number, yaw: number, state: string, nhp: number) {
      this.pos.x = nx; this.pos.y = ny; this.pos.z = nz; this.yaw = yaw; (this.brain as { state: string }).state = state; this.hp = nhp;
    },
  } as unknown as Enemy;
}

class FakeWorld implements NetWorld {
  t = 0;
  me: LocalPose;
  hp = 1000;
  max = 1000;
  down = false;
  canSwitch = false;
  frozen = false;
  readonly log: string[] = [];
  readonly remotes = new Map<number, Pt & { hp: number }>();
  readonly enemies: Enemy[] = [];
  readonly hurts: Array<{ atk: number; by: string }> = [];
  readonly pvps: Array<{ dmg: number; by: string }> = [];
  readonly flings: Pt[] = [];
  readonly feeds: string[] = [];
  readonly calls: string[] = [];
  readonly kills: Array<{ id: number; near: boolean; by: number }> = [];
  respawns: Array<{ share: number; at?: Pt }> = [];
  arenaOn = false;
  overs = 0;
  readonly heroes: number[] = [];
  readonly landed: Array<{ victim: number; dmg: number; shield: boolean; dodged?: boolean }> = [];
  pvpLanded(victim: number, dmg: number, shield: boolean, dodged = false): void { this.landed.push(dodged ? { victim, dmg, shield, dodged } : { victim, dmg, shield }); }
  /** Out of an arena-only realm to the last spot in the world (here: a fixed one). */
  leaveArena(): void { this.me.zone = 'island'; this.me.x = 40; this.me.z = 40; this.log.push('leave arena'); }
  goTo(at: Pt, zone: string): void { this.me.x = at.x; this.me.z = at.z; this.me.zone = zone; this.log.push(`go ${zone}`); }
  setHero(i: number): void { this.heroes.push(i); }
  revivingT = 0;

  constructor(readonly now0: () => number, x = 0, z = 0) {
    this.me = { x, y: 0, z, yaw: 0, vx: 0, vy: 0, vz: 0, mode: 'ground', hero: 0, zone: 'island', hp: 1000, max: 1000 };
  }

  now(): number { return this.now0(); }
  pose(): LocalPose { return { ...this.me, hp: this.hp, max: this.max }; }
  heroDown(): boolean { return this.down; }
  partyCanSwitch(): boolean { return this.canSwitch; }
  respawn(share: number, at?: Pt): void { if (at) { this.me.x = at.x; this.me.z = at.z; } this.down = false; this.hp = Math.round(this.max * share); this.respawns.push({ share, at }); }
  hurt(atk: number, _el: unknown, by: string): void { this.hurts.push({ atk, by }); this.hp -= atk; }
  pvpHurt(dmg: number, _kb: unknown, _s: number, by: string): boolean {
    if (this.down) return false;
    this.pvps.push({ dmg, by });
    this.hp -= dmg;
    return true;
  }
  fling(v: Pt): void { this.flings.push(v); }
  freeze(on: boolean): void { this.frozen = on; }
  /** Held in another player's hand or mind (PvP): where, or null when let go. */
  heldAt: Pt3 | null = null;
  held(at: Pt3 | null): void { this.heldAt = at; }
  /** Seized by the host's boss (Big Gerald): [its netId, his phase], null when let go. */
  seizes: Array<[number, number] | null> = [];
  seized(e: Enemy | null, phase = 1): void { this.seizes.push(e ? [e.netId, phase] : null); }
  /** A guest's throw of this host's mob, handed over (the host's carry flies it): [netId, v]. */
  mobThrows: [number, Pt3][] = [];
  throwMob(e: Enemy, v: Pt3): void { this.mobThrows.push([e.netId, v]); e.held = false; }
  readonly gear = new Map<number, number>();
  readonly wevs: string[] = [];
  /** The Pit's frogs another player moved here: [index, where]. */
  frogs: [number, Pt3][] = [];
  frogAt(i: number, at: Pt3): void { this.frogs.push([i, at]); }
  worldEvent(k: string, st: string, at: number[] | undefined, zone: string | null, from: number): void { this.wevs.push(`${from} ${k} ${st}${at ? ' ' + at.join(',') : ''}${zone ? ' ' + zone : ''}`); }
  readonly dreams = new Map<number, number | undefined>();
  remotePose(slot: number, p: { x: number; y: number; z: number; hp: number; gr?: number; dl?: number }): void { this.remotes.set(slot, { x: p.x, y: p.y, z: p.z, hp: p.hp }); this.gear.set(slot, p.gr ?? 0); this.dreams.set(slot, p.dl); }
  remoteGone(slot: number): void { this.remotes.delete(slot); this.log.push(`gone ${slot}`); }
  remoteCast(slot: number, m: { hero: string }): void { this.log.push(`cast ${slot} ${m.hero}`); }
  remoteShot(): void { this.log.push('shot'); }
  remoteBreak(): void { this.log.push('break'); }
  remoteDig(m: { d?: number }): void { this.log.push(`dig ${m.d ?? '?'}`); }
  remoteState(k: string, st: string): void { this.log.push(`state ${k} ${st}`); }
  remoteLift(k: string): void { this.log.push(`lift ${k}`); }
  reconcile(keys: string[]): void { this.log.push(`reconcile ${keys.join(',')}`); }
  remoteLand(k: string, at: Pt): void { this.log.push(`land ${k} ${at.x}`); }
  broken: string[] = [];
  brokenKeys(): string[] { return this.broken; }
  boardLines: unknown[] = [{ id: 'own' }];
  boardsIn: unknown[][] = [];
  boardOut(): unknown[] { return this.boardLines; }
  boardIn(l: unknown[]): void { this.boardsIn.push(l); }
  remoteAt(slot: number): Pt | null { return this.remotes.get(slot) ?? null; }
  mobs(): Enemy[] { return this.enemies; }
  enemyByNet(id: number): Enemy | undefined { return this.enemies.find((e) => e.netId === id); }
  netHit(e: Enemy, dmg: number, _kb: unknown, _s: number, _el: unknown, _h: boolean, _c: boolean, by: number): void {
    e.hp -= dmg;
    this.log.push(`netHit ${e.netId} ${dmg} by ${by}`);
    if (e.hp <= 0) { (e as unknown as { alive: boolean }).alive = false; net(this)?.killed(e, by); }
  }
  netKilled(e: Enemy, near: boolean, by: number): void { this.kills.push({ id: e.netId, near, by }); (e as unknown as { alive: boolean }).alive = false; }
  netSpawn(id: number, kind: string, x: number, z: number, _yaw?: number, summoned?: boolean, runner?: boolean): void {
    if (this.enemies.some((e) => e.netId === id)) return;
    this.enemies.push(fakeMob(id, x, z));
    this.log.push(`spawn ${id} ${kind}${summoned ? ' called' : ''}${runner ? ' runner' : ''} at ${x},${z}`);
  }
  /** Host: the mobs that came after the world began (the game's CombatSystem.runtimeMobs). */
  late: Enemy[] = [];
  runtimeMobs(): Enemy[] { return this.late.filter((e) => (e as unknown as { alive: boolean }).alive); }
  despawn(e: Enemy): void { this.enemies.splice(this.enemies.indexOf(e), 1); }
  sever(_e: Enemy, part: string): void { this.log.push(`sever ${part}`); }
  scale = 1;
  setCoopScale(f: (boss: boolean) => number): void { this.scale = f(false); }
  arena(a: unknown): void { this.arenaOn = !!a; }
  feed(killer: number, spell: string, victim: number): void { this.feeds.push(`${killer} ${spell} ${victim}`); }
  call(c: { text: string }): void { this.calls.push(c.text); }
  readonly toasts: string[] = [];
  toast(text: string): void { this.toasts.push(text); }
  mark(slot: number, _at: Pt, kind: string): void { this.log.push(`mark ${slot} ${kind}`); }
  chat(slot: number, text: string): void { this.log.push(`chat ${slot} ${text}`); }
  hitmark(): void {}
  matchChanged(): void {}
  over(): void { this.overs++; }
  reviving(_slot: number | null, t: number): void { this.revivingT = t; }
  /** The shared pile here (co-op loot): ids lying on this screen, and what this player got. */
  /** The river boats' places here (co-op: the host's, followed by its friends). */
  boatS: number[] = [];
  boatsIn: number[][] = [];
  boats(): number[] { return this.boatS; }
  followBoats(s: number[]): void { this.boatsIn.push(s); }
  readonly lying = new Set<number>();
  readonly gotLoot: number[] = [];
  readonly lootIn: Array<{ id: number; d: unknown }> = [];
  netLoot(p: Array<{ id: number; d: unknown }>): void { for (const q of p) { this.lying.add(q.id); this.lootIn.push({ id: q.id, d: q.d }); } }
  lootAsked(id: number): boolean { return this.lying.delete(id); }
  lootTaken(id: number, mine: boolean): void { if (this.lying.delete(id) && mine) this.gotLoot.push(id); }
}

type Pt3 = { x: number; y: number; z: number };
const nets = new WeakMap<FakeWorld, NetGame>();
const net = (w: FakeWorld) => nets.get(w);

function party(n: number, mode: GameMode = 'coop', opts: { teams?: Array<0 | 1> } = {}) {
  const hub = new LoopbackHub({ latency: 80 });
  const now = () => hub.now;
  const hostS = new Session({ transport: hub.listen('H'), role: 'host', ver: 'v', me: { name: 'Host', hero: 0, rank: 1 }, now });
  const worlds: FakeWorld[] = [new FakeWorld(now, 0, 0)];
  const sessions = [hostS];
  for (let i = 0; i < n; i++) {
    sessions.push(new Session({ transport: hub.connect(`G${i}`, 'H'), role: 'guest', host: 'H', ver: 'v', me: { name: `G${i}`, hero: 1, rank: 1, id: `tab${i}` }, now }));
    worlds.push(new FakeWorld(now, 3 + i * 2, 0));
  }
  const games = sessions.map((s, i) => { const g = new NetGame(s, worlds[i]); nets.set(worlds[i], g); s.onStart((info) => g.begin(info)); return g; });
  const run = (ms = 400) => { for (let t = 0; t < ms; t += 1000 / 60) { hub.advance(1000 / 60); for (const g of games) g.update(1 / 60); } };
  run();
  hostS.setMode(mode);
  if (opts.teams) opts.teams.forEach((t, slot) => hostS.setTeam(slot, t));
  for (const s of sessions.slice(1)) s.setReady(true);
  run();
  hostS.start();
  run(600);
  return { hub, worlds, sessions, games, run, host: games[0], hostW: worlds[0] };
}

describe('the typo wave over the wire', () => {
  it('everything in the Glyph Gorge at the co-op cap fits one snapshot message, with room to spare for the fallen', () => {
    const inGorge = ENEMY_SPAWNS.filter((s) => Math.hypot(s.x - ASCII.x, s.z - ASCII.z) < ASCII.radius).length;
    expect(inGorge).toBeGreaterThanOrEqual(8);
    // (The dead lie a few seconds before they are taken away: twice the cap covers a whole pack falling at once.)
    expect(inGorge + TYPO_CAP.coop * 2).toBeLessThanOrEqual(MOBS_PER_MSG);
    expect(TYPO_CAP.coop).toBeLessThanOrEqual(TYPO_CAP.high);
    expect(WAVES.at(-1)!.count).toBeGreaterThan(TYPO_CAP.coop);
  });
});

describe('co-op over the wire', () => {
  it('one shared pile: the host\'s loot lands on every screen, the first grab keeps it and it goes from everyone else (2026-11-21)', () => {
    const { worlds, games, run } = party(2);
    // Both guests stand near the kill (3 m, 5 m): the pile gets a roll for each player near it.
    expect(games[0].lootRolls({ pos: { x: 0, z: 0 } })).toBe(3);
    worlds[2].me.x = 400; run(400);
    expect(games[0].lootRolls({ pos: { x: 0, z: 0 } })).toBe(2);
    worlds[0].lying.add(7).add(8);
    games[0].loot([
      { id: 7, drop: { kind: 'item', itemId: 'yeti-pelt', count: 1 }, at: [1, 2, 3], vel: [0, 6, 1] },
      { id: 8, drop: { kind: 'shards', amount: 4 }, at: [1, 2, 3], vel: [1, 6, 0] },
    ]);
    run(400);
    for (const w of [worlds[1], worlds[2]]) expect(w.lootIn).toEqual([{ id: 7, d: { kind: 'item', itemId: 'yeti-pelt', count: 1 } }, { id: 8, d: { kind: 'shards', amount: 4 } }]);
    // Guest 1 grabs the pelt: it asks; the host gives it; it is gone from every screen, theirs alone.
    expect(games[1].claimLoot(7)).toBe(false);
    expect(games[2].claimLoot(7)).toBe(false);
    run(600);
    expect(worlds[1].gotLoot).toEqual([7]);
    expect(worlds[2].gotLoot).toEqual([]);
    expect([...worlds[0].lying]).toEqual([8]);
    expect([...worlds[2].lying]).toEqual([8]);
    // The host takes the coin itself: at once, and it goes from the guests' screens.
    expect(games[0].claimLoot(8)).toBe(true);
    run(400);
    expect(worlds[1].lying.size + worlds[2].lying.size).toBe(0);
    expect(worlds[1].gotLoot).toEqual([7]);
  });

  it('the host\'s river boats are where its friends\' are: their places on the river go out, the guests follow', () => {
    const { worlds, run } = party(1);
    worlds[0].boatS = [123.4, 401.9];
    worlds[1].boatS = [7, 9];
    run(1500);
    expect(worlds[1].boatsIn.at(-1)).toEqual([123.4, 401.9]);
    expect(worlds[0].boatsIn).toEqual([]);
  });

  it('a grab of something the host no longer has (a new host, gone from its world) is cleared off the asker\'s screen', () => {
    const { worlds, games, run } = party(1);
    worlds[1].lying.add(41);
    expect(games[1].claimLoot(41)).toBe(false);
    run(400);
    expect(worlds[1].lying.has(41)).toBe(false);
    expect(worlds[1].gotLoot).toEqual([]);
  });

  it('carries each hero\'s dream clock, whole seconds, so a friend who follows them in wakes with them (2026-11-21)', () => {
    const { worlds, run } = party(1);
    worlds[1].me.dl = 81.7;
    run(400);
    expect(worlds[0].dreams.get(1)).toBe(82);
    worlds[1].me.dl = undefined;
    run(400);
    expect(worlds[0].dreams.get(1)).toBeUndefined();
  });

  it('puts Croak down where they stood when the friend who had him leaves', () => {
    const { worlds, games, run, sessions } = party(2);
    worlds[1].me.x = 12; worlds[1].me.z = 9;
    games[1].worldEvent('croak', 'bagged');
    run(400);
    sessions[1].leave();
    run(3000);
    for (const w of [worlds[0], worlds[2]]) {
      expect(w.wevs.find((e) => e.startsWith('1 croak out'))).toMatch(/^1 croak out 12,0,9,0$/);
    }
  });

  it('shows everyone a friend\'s world events (Croak bagged, the crown taken), and a late joiner the latest of each (2026-11-21)', () => {
    const { worlds, games, run, hub } = party(2);
    games[1].worldEvent('croak', 'bagged');
    games[2].worldEvent('crown', 'hero');
    run(400);
    expect(worlds[0].wevs).toEqual(['1 croak bagged', '2 crown hero']);
    expect(worlds[2].wevs).toEqual(['1 croak bagged']);
    expect(worlds[1].wevs).toEqual(['2 crown hero']);
    games[1].worldEvent('croak', 'out', [4, 1, 5, 0.5], 'galaxy');
    run(400);
    expect(worlds[0].wevs.at(-1)).toBe('1 croak out 4,1,5,0.5 galaxy');
    const now = () => hub.now;
    const late = new FakeWorld(now, 0, 0);
    const s = new Session({ transport: hub.connect('L', 'H'), role: 'guest', host: 'H', ver: 'v', me: { name: 'Late', hero: 2, rank: 1 }, now });
    const g = new NetGame(s, late);
    s.onStart((info) => g.begin(info));
    for (let t = 0; t < 2000; t += 1000 / 60) { hub.advance(1000 / 60); for (const x of [...games, g]) x.update(1 / 60); }
    expect(late.wevs.sort()).toEqual(['1 croak out 4,1,5,0.5 galaxy', '2 crown hero']);
  });

  it('a late joiner learns Sir Bonesworth has lost his crown, even after he sat back down (review of v15.5)', () => {
    const { games, run, hub } = party(1);
    games[0].worldEvent('keeper', 'rise');
    games[0].worldEvent('keeper', 'up');
    games[0].worldEvent('keeper', 'beaten');
    games[0].worldEvent('keeper', 'seated');
    run(400);
    const now = () => hub.now;
    const late = new FakeWorld(now, 0, 0);
    const s = new Session({ transport: hub.connect('L', 'H'), role: 'guest', host: 'H', ver: 'v', me: { name: 'Late', hero: 2, rank: 1 }, now });
    const g = new NetGame(s, late);
    s.onStart((info) => g.begin(info));
    for (let t = 0; t < 2000; t += 1000 / 60) { hub.advance(1000 / 60); for (const x of [...games, g]) x.update(1 / 60); }
    expect(late.wevs).toContain('0 keeper lost');
  });

  it('a late joiner gets the memories won before they came quietly, never as a flashback to sit through (v15)', () => {
    const { worlds, games, run, hub } = party(1);
    games[1].worldEvent('mem-crown', 'won');
    run(400);
    expect(worlds[0].wevs).toEqual(['1 mem-crown won']);
    const late = new FakeWorld(() => hub.now, 0, 0);
    const s = new Session({ transport: hub.connect('L', 'H'), role: 'guest', host: 'H', ver: 'v', me: { name: 'Late', hero: 2, rank: 1 }, now: () => hub.now });
    const g = new NetGame(s, late);
    s.onStart((info) => g.begin(info));
    for (let t = 0; t < 2000; t += 1000 / 60) { hub.advance(1000 / 60); for (const x of [...games, g]) x.update(1 / 60); }
    expect(late.wevs).toEqual(['1 mem-crown had']);
  });

  describe('mobs that came after the world began (the risen dead, a typo wave)', () => {
    const spawns = (w: FakeWorld) => w.log.filter((l) => l.startsWith('spawn'));
    /** A mob the host raised mid-game, as its game made it. */
    const raised = (w: FakeWorld, id: number, x: number, z: number, o: { kind?: string; runner?: boolean; summoned?: boolean } = {}) => {
      const e = fakeMob(id, x, z);
      Object.assign(e.def, { kind: o.kind ?? 'grave-skeleton', runner: o.runner });
      e.summoned = !!o.summoned;
      w.enemies.push(e);
      w.late.push(e);
      return e;
    };
    const joinLate = (hub: LoopbackHub, games: NetGame[], name = 'L') => {
      const late = new FakeWorld(() => hub.now, 0, 0);
      const s = new Session({ transport: hub.connect(name, 'H'), role: 'guest', host: 'H', ver: 'v', me: { name: 'Late', hero: 2, rank: 1 }, now: () => hub.now });
      const g = new NetGame(s, late);
      s.onStart((info) => g.begin(info));
      for (let t = 0; t < 2000; t += 1000 / 60) { hub.advance(1000 / 60); for (const x of [...games, g]) x.update(1 / 60); }
      return { late, g };
    };

    it('a late joiner is told of each one still alive, where it is now, a wave\'s runner as a runner; those there are not told twice', () => {
      const { worlds, games, run, hub } = party(1);
      const a = raised(worlds[0], 900, 5, 6);
      const b = raised(worlds[0], 901, 7, 8, { kind: 'typo-teal', runner: true, summoned: true });
      const dead = raised(worlds[0], 902, 1, 1);
      for (const e of [a, b, dead]) games[0].spawned(e);
      run(400);
      expect(spawns(worlds[1])).toEqual(['spawn 900 grave-skeleton at 5,6', 'spawn 901 typo-teal called runner at 7,8', 'spawn 902 grave-skeleton at 1,1']);
      // It has walked on, and one has fallen, by the time the friend comes.
      a.pos.x = 15; a.pos.z = 16;
      (dead as unknown as { alive: boolean }).alive = false;
      const { late, g } = joinLate(hub, games);
      expect(spawns(late)).toEqual(['spawn 900 grave-skeleton at 15,16', 'spawn 901 typo-teal called runner at 7,8']);
      expect(spawns(worlds[1]).length).toBe(3);
      // ...and it is drawn where the host has it from then on.
      a.pos.x = 20;
      for (let t = 0; t < 2500; t += 1000 / 60) { hub.advance(1000 / 60); for (const x of [...games, g]) x.update(1 / 60); }
      const drawn = late.enemies.find((e) => e.netId === 900)!;
      g.puppet(drawn, 1 / 60);
      expect(drawn.pos.x).toBeCloseTo(20, 0);
    });

    it('a game started with some already risen: every friend is told of them as it starts', () => {
      const hub = new LoopbackHub({ latency: 80 });
      const now = () => hub.now;
      const hostS = new Session({ transport: hub.listen('H'), role: 'host', ver: 'v', me: { name: 'Host', hero: 0, rank: 1 }, now });
      const guestS = new Session({ transport: hub.connect('G', 'H'), role: 'guest', host: 'H', ver: 'v', me: { name: 'G', hero: 1, rank: 1, id: 'tab' }, now });
      const worlds = [new FakeWorld(now, 0, 0), new FakeWorld(now, 3, 0)];
      const games = [hostS, guestS].map((s, i) => { const g = new NetGame(s, worlds[i]); nets.set(worlds[i], g); s.onStart((info) => g.begin(info)); return g; });
      const run = (ms: number) => { for (let t = 0; t < ms; t += 1000 / 60) { hub.advance(1000 / 60); for (const g of games) g.update(1 / 60); } };
      run(400);
      raised(worlds[0], 700, 2, 3);
      guestS.setReady(true);
      run(400);
      hostS.start();
      run(800);
      expect(spawns(worlds[1])).toEqual(['spawn 700 grave-skeleton at 2,3']);
    });

    it('the typo wave: a late joiner hears the wave that is on, never a knock nor how long the door was quiet', () => {
      const { worlds, games, run, hub } = party(1);
      games[1].worldEvent('typos', 'challenge');
      run(400);
      expect(worlds[0].wevs).toEqual(['1 typos challenge']);
      games[0].worldEvent('typos', 'warn', undefined, 'ascii');
      games[0].worldEvent('typos', 'wave', [2, 9], 'ascii');
      run(400);
      expect(worlds[1].wevs).toEqual(['0 typos warn ascii', '0 typos wave 2,9 ascii']);
      expect(joinLate(hub, games, 'L1').late.wevs).toEqual(['0 typos wave 2,9 ascii']);
      games[0].worldEvent('typos', 'won', undefined, 'ascii');
      games[0].worldEvent('typos', 'quiet', [140], 'ascii');
      run(400);
      expect(worlds[1].wevs.at(-1)).toBe('0 typos quiet 140 ascii');
      // (The win is what is kept: a guest's own game pays nothing for a wave it never saw. TypoWaveEvent.)
      expect(joinLate(hub, games, 'L2').late.wevs).toEqual(['0 typos won ascii']);
    });

    it('typos infect: the start reaches a guest whole (the host\'s clock and the three biters\' ids), a biter lost with its time; a late joiner hears the start and each biter lost since (review 6)', () => {
      const { worlds, games, run, hub } = party(1);
      games[0].worldEvent('typo-infect', 'start', [1234.5678, 700, 701, 702], 'ascii');
      run(400);
      // (Four numbers is the most a world event carries, each kept to two places: game/TypoInfectScene counts on both.)
      expect(worlds[1].wevs).toEqual(['0 typo-infect start 1234.57,700,701,702 ascii']);
      // Joining while it plays untouched: the start, and so the scene from where it is.
      expect(joinLate(hub, games, 'L1').late.wevs).toEqual(['0 typo-infect start 1234.57,700,701,702 ascii']);
      games[0].worldEvent('typo-infect', 'down', [1, 7.53], 'ascii');
      run(400);
      expect(worlds[1].wevs.at(-1)).toBe('0 typo-infect down 1,7.53 ascii');
      // After a biter was lost: the start still, then that word, so the scene is rebuilt as it stands (the last word
      // alone, a 'down', was nothing to a screen with no scene: the pilgrims were never seen).
      expect(joinLate(hub, games, 'L2').late.wevs).toEqual(['0 typo-infect start 1234.57,700,701,702 ascii', '0 typo-infect down 1,7.53 ascii']);
    });

    it('typos infect: what became of every biter is kept beside the start, never the thanks for a save; the next scene forgets the last one\'s (review 6)', () => {
      const { games, run, hub } = party(1);
      games[0].worldEvent('typo-infect', 'start', [1234.5678, 700, 701, 702], 'ascii');
      games[0].worldEvent('typo-infect', 'down', [1, 7.53], 'ascii');
      games[0].worldEvent('typo-infect', 'provoked', [0, 8.1], 'ascii');
      games[0].worldEvent('typo-infect', 'saved', [0, 0], 'ascii');
      run(400);
      expect(joinLate(hub, games, 'L1').late.wevs).toEqual([
        '0 typo-infect start 1234.57,700,701,702 ascii', '0 typo-infect down 1,7.53 ascii', '0 typo-infect provoked 0,8.1 ascii',
      ]);
      games[0].worldEvent('typo-infect', 'end', undefined, 'ascii');
      games[0].worldEvent('typo-infect', 'start', [1300, 710, 711, 712], 'ascii');
      run(400);
      expect(joinLate(hub, games, 'L2').late.wevs).toEqual(['0 typo-infect start 1300,710,711,712 ascii']);
    });

    it('typos infect, over: the end is what a late joiner hears, never a start long past nor the thanks for a save they missed', () => {
      const { worlds, games, run, hub } = party(1);
      games[0].worldEvent('typo-infect', 'start', [88.1, 700, 701, 702], 'ascii');
      games[0].worldEvent('typo-infect', 'down', [1, 6.2], 'ascii');
      games[0].worldEvent('typo-infect', 'saved', [1, 0], 'ascii');
      games[0].worldEvent('typo-infect', 'end', undefined, 'ascii');
      run(400);
      expect(worlds[1].wevs.slice(-2)).toEqual(['0 typo-infect saved 1,0 ascii', '0 typo-infect end ascii']);
      expect(joinLate(hub, games, 'L1').late.wevs).toEqual(['0 typo-infect end ascii']);
    });

    it('no word of them in a PvP match (the mobs are put away)', () => {
      const { worlds, games, hub } = party(1, 'ffa');
      raised(worlds[0], 900, 5, 6);
      const { late } = joinLate(hub, games);
      expect(spawns(late)).toEqual([]);
      expect(spawns(worlds[1])).toEqual([]);
    });
  });

  it('a late joiner hears that Yung Lune is up, but never a fight that is over (no purse for a fight they missed)', () => {
    const { games, run, hub } = party(1);
    const joinLate = () => {
      const late = new FakeWorld(() => hub.now, 0, 0);
      const s = new Session({ transport: hub.connect(`L${hub.now}`, 'H'), role: 'guest', host: 'H', ver: 'v', me: { name: 'Late', hero: 2, rank: 1 }, now: () => hub.now });
      const g = new NetGame(s, late);
      s.onStart((info) => g.begin(info));
      for (let t = 0; t < 2000; t += 1000 / 60) { hub.advance(1000 / 60); for (const x of [...games, g]) x.update(1 / 60); }
      return late.wevs.filter((w) => w.includes('lune'));
    };
    games[0].worldEvent('lune', 'up');
    run(400);
    expect(joinLate()).toEqual(['0 lune up']);
    games[0].worldEvent('lune', 'beaten');
    run(400);
    expect(joinLate()).toEqual([]);
  });

  it('carries what each hero has on (the fungus walk, the sack, the crown, a ride) in the pose (2026-11-21)', () => {
    const { worlds, run } = party(1);
    worlds[1].me.gr = GEAR.FUNGUS | GEAR.SACK;
    run(400);
    expect(worlds[0].gear.get(1)).toBe(GEAR.FUNGUS | GEAR.SACK);
    worlds[1].me.gr = 0;
    run(400);
    expect(worlds[0].gear.get(1)).toBe(0);
  });

  it('starting co-op after a match in the Pit brings everyone out of it, together at the host (2026-11-21)', () => {
    const { worlds, sessions, run } = party(1, 'ffa');
    for (const w of worlds) w.me.zone = 'pit';
    sessions[0].toLobby(); run();
    sessions[0].setMode('coop'); sessions[0].start(); run(2000);
    expect(worlds[0].me.zone).toBe('island');
    expect(worlds[1].me.zone).toBe('island');
    expect(Math.hypot(worlds[1].me.x - worlds[0].me.x, worlds[1].me.z - worlds[0].me.z)).toBeLessThan(4);
  });

  it('a guest who comes back in (a refresh) standing in the Pit is brought to the host; one in the world stays put', () => {
    const { worlds, run, hub, games } = party(1);
    worlds[0].me.x = 70; worlds[0].me.z = 20;
    run(400);
    const now = () => hub.now;
    const late = new FakeWorld(now, 0, 0);
    late.me.zone = 'pit';
    const s = new Session({ transport: hub.connect('L', 'H'), role: 'guest', host: 'H', ver: 'v', me: { name: 'Late', hero: 2, rank: 1 }, now });
    const g = new NetGame(s, late);
    s.onStart((info) => g.begin(info));
    for (let t = 0; t < 2500; t += 1000 / 60) { hub.advance(1000 / 60); for (const x of [...games, g]) x.update(1 / 60); }
    expect(late.me.zone).toBe('island');
    expect(Math.hypot(late.me.x - 70, late.me.z - 20)).toBeLessThan(4);
    expect(worlds[1].log).not.toContain('go island');
  });

  it('gives guests the host\'s mob scale, so their boss bars measure against it (2026-11-21)', () => {
    const { worlds } = party(1);
    expect(worlds[0].scale).toBeCloseTo(1.6);
    expect(worlds[1].scale).toBeCloseTo(1.6);
  });

  it('a guest who leaves the session has solo mobs again: the scale the host gave it goes with the session', () => {
    const { worlds, games } = party(1);
    expect(worlds[1].scale).toBeCloseTo(1.6);
    // (Multiplayer.teardown: the guest's NetGame ends, then combat.net is cleared; every mob risen after is a solo mob.)
    games[1].end();
    expect(worlds[1].scale).toBe(1);
    // The host's own way out still does it, as before.
    games[0].end();
    expect(worlds[0].scale).toBe(1);
  });

  it('shows everyone where everyone is (20 Hz poses)', () => {
    const { worlds, run } = party(2);
    worlds[1].me.x = 12; worlds[1].me.z = -4;
    run(500);
    expect(worlds[0].remoteAt(1)).toMatchObject({ x: 12, z: -4 });
    expect(worlds[2].remoteAt(1)).toMatchObject({ x: 12, z: -4 });
    expect(worlds[1].remoteAt(0)).toMatchObject({ x: 0, z: 0 });
  });

  it('scales the host\'s mobs for three players', () => {
    const { hostW } = party(2);
    expect(hostW.scale).toBeCloseTo(2.2);
  });

  it('sends the host\'s mobs to the guests, who draw them where the host has them', () => {
    const { worlds, run, games } = party(1);
    const hm = fakeMob(7, 10, 10);
    worlds[0].enemies.push(hm);
    const gm = fakeMob(7, 10, 10);
    worlds[1].enemies.push(gm);
    hm.pos.x = 20;
    (hm.brain as { state: string }).state = 'chase';
    run(800);
    games[1].puppet(gm, 1 / 60);
    expect(gm.pos.x).toBeCloseTo(20, 0);
    expect(gm.brain.state).toBe('chase');
  });

  it('a guest\'s grab on the host\'s mob: the host holds it where the guest\'s fist is, then flies the throw (2026-11-21)', () => {
    const { worlds, run, games } = party(1);
    const hm = fakeMob(7, 10, 10);
    worlds[0].enemies.push(hm);
    const gm = fakeMob(7, 10, 10);
    worlds[1].enemies.push(gm);
    games[1].holdMob(gm, { x: 11, y: 1.2, z: 10 });
    run(200);
    expect(hm.held).toBe(true);
    expect(hm.pos).toEqual({ x: 11, y: 1.2, z: 10 });
    games[1].flingMob(gm, { x: 8, y: 5, z: 0 }, { x: 11.5, y: 1.3, z: 10 });
    run(200);
    expect(worlds[0].mobThrows).toEqual([[7, { x: 8, y: 5, z: 0 }]]);
    expect(hm.pos).toEqual({ x: 11.5, y: 1.3, z: 10 });
  });

  it('a Pit frog another player carries or throws is seen where they have it, on every screen (2026-11-21)', () => {
    const { worlds, run, games } = party(2, 'ffa');
    games[1].frog(2, { x: 4, y: 2.5, z: 1 });
    run(200);
    expect(worlds[0].frogs).toEqual([[2, { x: 4, y: 2.5, z: 1 }]]);
    expect(worlds[2].frogs).toEqual([[2, { x: 4, y: 2.5, z: 1 }]]);
    expect(worlds[1].frogs).toEqual([]);
    // (Nonsense is dropped: a frog that is not there, a place that is not a place.)
    games[1].frog(9, { x: 4, y: 2.5, z: 1 });
    games[0].frog(1, { x: NaN, y: 0, z: 0 });
    run(200);
    expect(worlds[2].frogs.length).toBe(1);
  });

  it('a host mob a guest stopped holding (no throw: the guest left, dropped it) is let go after 0.6 s', () => {
    const { worlds, run, games } = party(1);
    const hm = fakeMob(7, 10, 10);
    worlds[0].enemies.push(hm);
    games[1].holdMob(fakeMob(7, 10, 10), { x: 11, y: 1.2, z: 10 });
    run(200);
    expect(hm.held).toBe(true);
    run(800);
    expect(hm.held).toBe(false);
  });

  it('resolves a guest\'s blow on the host\'s mob and tells every machine it died (loot for those near)', () => {
    const { worlds, run, games } = party(2);
    for (const w of worlds) w.enemies.push(fakeMob(3, 4, 4, 60));
    worlds[2].me.x = 500; // far away: no share
    run(300);
    games[1].hit(worlds[1].enemies[0], 70, { x: 1, z: 0 }, 1, null, false, false, { x: 4, y: 1, z: 4 });
    run(600);
    expect(worlds[0].log).toContain('netHit 3 70 by 1');
    expect(worlds[1].kills).toEqual([{ id: 3, near: true, by: 1 }]);
    expect(worlds[2].kills).toEqual([{ id: 3, near: false, by: 1 }]);
  });

  it('a guest\'s challenge to a boss who is already up does not forget he is up (review 2026-11-22)', () => {
    const { run, games } = party(1);
    const h = games[0] as unknown as { keepWev(m: unknown, by: number): void; wevs: Map<string, { st: string }> };
    h.keepWev({ t: 'wev', k: 'lune', st: 'up' }, 0);
    h.keepWev({ t: 'wev', k: 'lune', st: 'challenge' }, 1);
    run(100);
    expect(h.wevs.get('lune')?.st).toBe('up');
  });

  it('a mob of the host\'s own with no net id dies on the host alone: no guest loses one of its own (review 2026-11-22)', () => {
    const { worlds, run, games } = party(1);
    worlds[1].enemies.push(fakeMob(-1, 4, 4, 60));
    run(300);
    games[0].killed(fakeMob(-1, 0, 0, 60), 0);
    run(600);
    expect(worlds[1].kills).toEqual([]);
  });

  it('lands a host mob\'s blow on a guest through the guest\'s own game', () => {
    const { worlds, run, host } = party(1);
    run(300);
    const allies = host.allies();
    expect(allies.length).toBe(1);
    allies[0].blow(120, null, 'Ghoul', { x: 0, z: 0 });
    run(300);
    expect(worlds[1].hurts).toEqual([{ atk: 120, by: 'Ghoul' }]);
  });

  it('Big Gerald seizes a guest: the guest\'s own game lifts, swings and throws them; a rescue lets them go (2026-11-21)', () => {
    const { worlds, run, host } = party(1);
    const gerald = { netId: 7, alive: true, def: { boss: true } } as unknown as Enemy;
    worlds[1].enemies.push(gerald);
    run(300);
    const ally = host.allies()[0];
    expect(ally.seize).toBeTypeOf('function');
    ally.seize!(gerald, 3);
    run(300);
    expect(worlds[1].seizes).toEqual([[7, 3]]);
    host.unseize(1);
    run(300);
    expect(worlds[1].seizes.at(-1)).toEqual(null);
  });

  it('replays casts, shots and breaks on the others', () => {
    const { worlds, run, games } = party(2);
    games[2].cast('orlan', 3, { x: 1, y: 0, z: 1 }, false);
    games[2].shot({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 10 }, 'player', 'arrow', 0xffffff, 0.2, undefined, 0);
    games[2].breakAt({ t: 'break', at: [1, 0, 1], r: 2, kind: 'smash' });
    run(400);
    for (const w of [worlds[0], worlds[1]]) expect(w.log).toEqual(expect.arrayContaining(['cast 2 orlan', 'shot', 'break']));
    expect(worlds[2].log).not.toContain('cast 2 orlan');
  });

  it('downs a player whose whole party fell, and a friend holding Q for 3 s picks them up', () => {
    const { worlds, run, games } = party(1);
    worlds[1].down = true;
    expect(games[1].down()).toBe(true);
    run(400);
    expect(games[0].downed.has(1)).toBe(true);
    worlds[0].me.x = worlds[1].me.x + 1;
    run(300);
    games[0].holdingRevive = true;
    run(REVIVE_HOLD * 1000 + 400);
    expect(worlds[1].respawns.at(-1)?.share).toBe(0.4);
    expect(worlds[1].down).toBe(false);
    // (A second revive arriving late, they are already up: nothing happens, no knock down to 40%. Review 2026-11-22.)
    worlds[1].hp = 999;
    const ups = worlds[1].respawns.length;
    games[0].update(0);
    (games[1] as unknown as { revived(f: number, m: unknown): void }).revived(0, { t: 'revive', slot: 1, by: 0 });
    expect(worlds[1].respawns.length).toBe(ups);
    expect(worlds[1].hp).toBe(999);
  });

  it('revives on Q, not F (F is every door and talk: the playtest of 2026-11-21), and says so', () => {
    expect(REVIVE_KEY).toBe('KeyQ');
    const { worlds, run, games } = party(1);
    worlds[1].down = true;
    games[1].down();
    run(400);
    expect(worlds[1].toasts.join(' ')).toMatch(/hold Q/i);
    expect(worlds[0].toasts.join(' ')).toMatch(/hold Q/i);
    expect(worlds[0].toasts.join(' ')).not.toMatch(/hold F/i);
  });

  it('a downed player\'s own hired soldier gets them up: up on their screen, off the down list everywhere (2026-11-21)', () => {
    const { worlds, run, games } = party(1);
    worlds[1].down = true;
    games[1].down();
    run(400);
    expect(games[0].downLeft(1)).not.toBeNull();
    const ups = worlds[1].respawns.length;
    games[1].reviveSelf('Sir Hired');
    run(400);
    expect(worlds[1].respawns.length).toBe(ups + 1);
    expect(games[0].downLeft(1)).toBeNull();
    expect(worlds[0].toasts.join(' ')).toMatch(/back up/i);
  });

  it('knows how long a downed friend has left (the help sign counts it down)', () => {
    const { worlds, run, games } = party(1);
    worlds[1].down = true;
    games[1].down();
    run(400);
    run(2000);
    const left = games[0].downLeft(1);
    expect(left).not.toBeNull();
    expect(left!).toBeGreaterThan(26);
    expect(left!).toBeLessThan(29);
    expect(games[0].downLeft(0)).toBeNull();
  });

  it('shows no get-up countdown on a 2v2 teammate (the match decides revives there, nothing happens at 0:00)', () => {
    const { worlds, run, games } = party(3, 'duo', { teams: [0, 1, 0, 1] });
    run(3600);
    worlds[2].down = true;
    games[2].down();
    run(1000);
    expect(games[0].downLeft(2)).toBeNull();
  });

  it('never swaps a fallen hero for another: down, even with the party\'s others standing (playtest 2026-11-20)', () => {
    const { worlds, games } = party(1);
    expect(worlds[1].heroes.at(-1)).toBe(1);
    worlds[1].canSwitch = true;
    worlds[1].down = true;
    expect(games[1].down()).toBe(true);
  });

  it('leaving the session while in the Pit walks you out of it: the Pit is for matches only (review, round 10)', () => {
    const { worlds, games, run } = party(1, 'ffa');
    for (const w of worlds) w.me.zone = 'pit';
    run(400);
    games[1].end();
    expect(worlds[1].me.zone).toBe('island');
    games[0].end();
    expect(worlds[0].me.zone).toBe('island');
  });

  it('ending a session out in the world leaves you where you stand', () => {
    const { worlds, games } = party(1);
    worlds[1].me.zone = 'vale';
    games[1].end();
    expect(worlds[1].me.zone).toBe('vale');
    expect(worlds[1].log).not.toContain('leave arena');
  });

  it('ends the session for the guests when the host leaves', () => {
    const { sessions, run, worlds } = party(1);
    sessions[0].leave();
    run(400);
    expect(sessions[1].phase).toBe('ended');
    expect(sessions[1].endReason).toBe('host-left');
    void worlds;
  });
});

describe('PvP over the wire', () => {
  it('counts down 3-2-1 with everyone held, then lets them fight', () => {
    const { worlds, run, host } = party(1, 'ffa');
    expect(worlds[1].frozen).toBe(true);
    expect(worlds[1].arenaOn).toBe(true);
    expect(worlds[1].respawns.length).toBeGreaterThan(0);
    run(3600);
    expect(host.matchState?.phase).toBe('live');
    expect(worlds[1].frozen).toBe(false);
  });

  it('carries a blow through the host, tuned and capped, to the victim; the kill goes into the match and the feed', () => {
    const { worlds, run, games, host } = party(1, 'ffa');
    run(3600);
    const rival = { rival: 0 } as unknown as Enemy;
    games[1].pvp(rival, 5000, { x: 1, z: 0 }, 1, 'attack', null);
    run(400);
    expect(worlds[0].pvps).toEqual([{ dmg: 400, by: 'G0' }]);
    worlds[0].hp = 0;
    worlds[0].down = true;
    expect(games[0].down()).toBe(true);
    run(400);
    expect(host.matchState?.p[1].kills).toBe(1);
    expect(host.matchState?.p[1].score).toBe(1);
    expect(worlds[1].feeds).toContain('1 attack 0');
    expect(worlds[0].feeds).toContain('1 attack 0');
    expect(worlds[1].calls.some((c) => c.startsWith('First Blood'))).toBe(true);
  });

  it('lands two quick blows in a row on a player (no tiny invulnerability after each hit)', () => {
    const { worlds, run, games } = party(1, 'ffa');
    run(3600);
    games[1].pvp({ rival: 0 } as unknown as Enemy, 100, { x: 1, z: 0 }, 1, 'attack', null);
    run(50);
    games[1].pvp({ rival: 0 } as unknown as Enemy, 100, { x: 1, z: 0 }, 1, 'arrow', null);
    run(400);
    expect(worlds[0].pvps.length).toBe(2);
  });

  it('tells the attacker what landed (the number they see), or that a spawn shield took it', () => {
    const { worlds, run, games, host } = party(1, 'ffa');
    run(3600);
    games[1].pvp({ rival: 0 } as unknown as Enemy, 100, { x: 1, z: 0 }, 1, 'attack', null);
    run(400);
    expect(worlds[1].landed).toEqual([{ victim: 0, dmg: 80, shield: false }]);
    host.match!.s.p[0].shield = 2;
    games[1].pvp({ rival: 0 } as unknown as Enemy, 100, { x: 1, z: 0 }, 1, 'attack', null);
    run(400);
    expect(worlds[1].landed.at(-1)).toEqual({ victim: 0, dmg: 0, shield: true });
  });

  it('a blow that lands after the roll is done hurts; only the roll itself slips one, and the attacker sees DODGE (2026-11-21)', () => {
    const { worlds, run, games } = party(1, 'ffa');
    run(3600);
    // The host rolled 0.3 s ago (the roll is over, the old 1 s window is not): the blow lands, as the attacker was told.
    worlds[0].me.dg = 0.3;
    games[1].pvp({ rival: 0 } as unknown as Enemy, 100, { x: 1, z: 0 }, 1, 'attack', null);
    run(400);
    expect(worlds[0].pvps.length).toBe(1);
    expect(worlds[1].landed.at(-1)).toEqual({ victim: 0, dmg: 80, shield: false });
    // Mid-roll: nothing lands, and the attacker sees why.
    worlds[0].me.dg = 0.05;
    games[1].pvp({ rival: 0 } as unknown as Enemy, 100, { x: 1, z: 0 }, 1, 'attack', null);
    run(400);
    expect(worlds[0].pvps.length).toBe(1);
    expect(worlds[1].landed.at(-1)).toEqual({ victim: 0, dmg: 0, shield: false, dodged: true });
  });

  it('a burst\'s opening guards its caster in PvP as against mobs: the host sees it in the pose (the review of 2026-11-21)', () => {
    const { worlds, run, games } = party(1, 'ffa');
    run(3600);
    worlds[1].me.gr = GEAR.GUARD;
    run(300);
    games[0].pvp({ rival: 1 } as unknown as Enemy, 100, { x: 1, z: 0 }, 1, 'attack', null);
    run(400);
    expect(worlds[1].pvps.length).toBe(0);
    expect(worlds[0].landed.at(-1)).toMatchObject({ victim: 1, dmg: 0, dodged: true });
    worlds[1].me.gr = undefined;
    run(300);
    games[0].pvp({ rival: 1 } as unknown as Enemy, 100, { x: 1, z: 0 }, 1, 'attack', null);
    run(400);
    expect(worlds[1].pvps.length).toBe(1);
  });

  it('a guest who rolled is judged by the host from their pose: mid-roll slips, after it lands', () => {
    const { worlds, run, games } = party(1, 'ffa');
    run(3600);
    // (Their pose with the roll in it reaches the host a moment later: the host ages it by that moment.)
    worlds[1].me.dg = 0;
    run(200);
    games[0].pvp({ rival: 1 } as unknown as Enemy, 100, { x: 1, z: 0 }, 1, 'attack', null);
    run(400);
    expect(worlds[1].pvps.length).toBe(0);
    expect(worlds[0].landed.at(-1)).toMatchObject({ victim: 1, dmg: 0, dodged: true });
    worlds[1].me.dg = undefined;
    run(200);
    games[0].pvp({ rival: 1 } as unknown as Enemy, 100, { x: 1, z: 0 }, 1, 'attack', null);
    run(400);
    expect(worlds[1].pvps.length).toBe(1);
  });

  it('never lets teammates hurt each other in 2v2', () => {
    const { worlds, run, games } = party(3, 'duo', { teams: [0, 1, 0, 1] });
    run(3600);
    games[2].pvp({ rival: 0 } as unknown as Enemy, 100, { x: 1, z: 0 }, 1, 'attack', null);
    games[1].pvp({ rival: 0 } as unknown as Enemy, 100, { x: 1, z: 0 }, 1, 'attack', null);
    run(400);
    expect(worlds[0].pvps.map((p) => p.by)).toEqual(['G0']);
  });

  it('throws a rival (telekinesis) and credits the thrower', () => {
    const { worlds, run, games, host } = party(1, 'ffa');
    run(3600);
    games[0].fling({ rival: 1 } as unknown as Enemy, { x: 20, y: 8, z: 0 });
    run(400);
    expect(worlds[1].flings).toEqual([{ x: 20, y: 8, z: 0 }]);
    expect(host.matchState?.p[0].longestThrow).toBeGreaterThan(0);
  });

  it('a rival held in another player\'s hand is pinned there on their own screen, and let go when thrown (2026-11-21)', () => {
    const { worlds, run, games } = party(1, 'ffa');
    run(3600);
    const rival = { rival: 1 } as unknown as Enemy;
    games[0].hold(rival, { x: 3, y: 2.5, z: 4 });
    run(300);
    expect(worlds[1].heldAt).toEqual({ x: 3, y: 2.5, z: 4 });
    games[0].hold(rival, { x: 3.5, y: 2.6, z: 4 });
    run(300);
    expect(worlds[1].heldAt).toEqual({ x: 3.5, y: 2.6, z: 4 });
    games[0].fling(rival, { x: 12, y: 6, z: 0 });
    run(300);
    expect(worlds[1].heldAt).toBeNull();
    expect(worlds[1].flings.at(-1)).toEqual({ x: 12, y: 6, z: 0 });
  });

  it('a guest can hold the host, and a teammate in 2v2 is never held', () => {
    const { worlds, run, games } = party(3, 'duo', { teams: [0, 1, 0, 1] });
    run(3600);
    games[1].hold({ rival: 0 } as unknown as Enemy, { x: 1, y: 2, z: 1 });
    games[2].hold({ rival: 0 } as unknown as Enemy, { x: 9, y: 2, z: 9 });
    run(300);
    expect(worlds[0].heldAt).toEqual({ x: 1, y: 2, z: 1 });
  });

  it('one life a round: the dead stay down until the round ends, then everyone is back at a spawn, full health', () => {
    const { worlds, run, games, host } = party(2, 'ffa');
    run(3600);
    worlds[1].down = true;
    games[1].down();
    const before = worlds[1].respawns.length;
    run(6000);
    expect(worlds[1].respawns.length).toBe(before);
    expect(host.matchState?.phase).toBe('live');
    worlds[2].down = true;
    games[2].down();
    run(400);
    expect(host.matchState?.phase).toBe('round-over');
    expect(host.matchState?.p[0].score).toBe(1);
    run(4400);
    expect(worlds[1].respawns.length).toBe(before + 1);
    expect(worlds[1].respawns.at(-1)?.share).toBe(1);
    // (On the ground at its spawn, found by the guest's own probe: never a height of 0. Review 2026-11-22.)
    expect(Number.isNaN(worlds[1].respawns.at(-1)?.at?.y)).toBe(true);
  });

  it('a match of four starts everyone on a different spawn (4-player playtest 2026-11-22: three guests on one spot)', () => {
    const { worlds } = party(3, 'ffa');
    const spots = worlds.map((w) => `${Math.round(w.me.x)},${Math.round(w.me.z)}`);
    expect(new Set(spots).size).toBe(4);
  });

  it('a refresh as WebRTC has it (the old link closes first) keeps a 1v1 going; one who never comes back loses it', () => {
    const { run, games, hub, host, sessions } = party(1, 'ffa');
    run(3600);
    expect(host.matchState?.phase).toBe('live');
    (sessions[1] as unknown as { t: { close(): void } }).t.close();
    run(2000);
    // (Their place is kept a while: the match goes on.)
    expect(host.matchState?.phase).toBe('live');
    const now = () => hub.now;
    const back = new FakeWorld(now, 0, 0);
    // (A fresh tab says hello with the default hero: the one picked in the lobby stays. 2-page playtest 2026-11-22.)
    const s = new Session({ transport: hub.connect('G0c', 'H'), role: 'guest', host: 'H', ver: 'v', me: { name: 'G0', hero: 0, rank: 1, id: 'tab0' }, now });
    const g = new NetGame(s, back);
    s.onStart((info) => g.begin(info));
    const all = [games[0], g];
    for (let t = 0; t < 1500; t += 1000 / 60) { hub.advance(1000 / 60); for (const x of all) x.update(1 / 60); }
    expect(s.slot).toBe(1);
    expect(s.me?.hero).toBe(1);
    expect(host.matchState?.phase).toBe('live');
    expect(host.matchState?.p[1]?.alive).toBe(true);
    // Gone for good this time: the match ends once the wait is over.
    (s as unknown as { t: { close(): void } }).t.close();
    for (let t = 0; t < 30000; t += 1000 / 60) { hub.advance(1000 / 60); games[0].update(1 / 60); }
    expect(host.matchState?.phase).toBe('over');
  });

  it('a refresh is no free heal and no way back from the dead (review 2026-11-22)', () => {
    const { worlds, run, games, hub, host, sessions } = party(2, 'ffa');
    run(3600);
    worlds[1].hp = 300; // 30%: the host hears it in their poses
    worlds[2].down = true; games[2].down(); // dead this round
    run(600);
    expect(host.matchState?.p[2]?.alive).toBe(false);
    const now = () => hub.now;
    const back = (i: number) => {
      (sessions[i] as unknown as { t: { close(): void } }).t.close();
      run(1000);
      const w = new FakeWorld(now, 0, 0);
      const s = new Session({ transport: hub.connect(`G${i}r`, 'H'), role: 'guest', host: 'H', ver: 'v', me: { name: `G${i}`, hero: 1, rank: 1, id: `tab${i - 1}` }, now });
      const g = new NetGame(s, w);
      s.onStart((info) => g.begin(info));
      games[i] = g;
      return w;
    };
    const w1 = back(1), w2 = back(2);
    for (let t = 0; t < 1500; t += 1000 / 60) { hub.advance(1000 / 60); for (const x of games) x.update(1 / 60); }
    expect(w1.respawns.at(-1)?.share).toBeCloseTo(0.3, 1);
    expect(w2.hp).toBeLessThanOrEqual(0);
    expect(host.matchState?.p[2]?.deaths).toBe(1);
  });

  it('a guest who refreshes mid-match is still in it: the match goes on, they are put back at a spawn (review 2026-11-22)', () => {
    const { worlds, run, games, hub, host } = party(1, 'ffa');
    run(3600);
    expect(host.matchState?.phase).toBe('live');
    const now = () => hub.now;
    const back = new FakeWorld(now, 0, 0);
    const s = new Session({ transport: hub.connect('G0b', 'H'), role: 'guest', host: 'H', ver: 'v', me: { name: 'G0', hero: 1, rank: 1, id: 'tab0' }, now });
    const g = new NetGame(s, back);
    s.onStart((info) => g.begin(info));
    for (let t = 0; t < 1500; t += 1000 / 60) { hub.advance(1000 / 60); for (const x of [...games, g]) x.update(1 / 60); }
    expect(host.matchState?.phase).toBe('live');
    expect(host.matchState?.p[1]?.alive).toBe(true);
    expect(host.matchState?.p[1]?.spectator).toBe(false);
    expect(back.respawns.length).toBeGreaterThan(0);
    void worlds;
  });

  it('puts every player on the hero they picked in the lobby', () => {
    const { worlds } = party(2, 'ffa');
    expect(worlds[0].heroes.at(-1)).toBe(0);
    expect(worlds[1].heroes.at(-1)).toBe(1);
    expect(worlds[2].heroes.at(-1)).toBe(1);
  });

  it('forgets a finished match when the next game starts (no second podium, no storm in co-op)', () => {
    const { run, games, hostW, sessions } = party(1, 'ffa');
    run(3600);
    games[0].matchState = { ...games[0].matchState!, phase: 'over' };
    games[0].end();
    expect(games[0].matchState).toBeNull();
    sessions[0].toLobby();
    sessions[0].setMode('coop');
    sessions[1].setReady(true);
    run(400);
    sessions[0].start();
    run(600);
    expect(games[0].matchState).toBeNull();
    expect(hostW.overs).toBe(0);
  });

  it('starts each match with fresh streaks (first blood again after a rematch)', () => {
    const { run, games } = party(1, 'ffa');
    const before = games[0].streaks;
    games[0].begin({ mode: 'ffa', arena: 'plaza', seed: 1, late: false });
    run(100);
    expect(games[0].streaks).not.toBe(before);
  });

  it('ignores rematch votes while the match is still live', () => {
    const { run, games, host } = party(1, 'ffa');
    run(3600);
    games[1].voteAgain();
    games[0].voteAgain();
    run(400);
    expect(host.matchState?.phase).toBe('live');
    expect(host.matchState?.clock).toBeGreaterThan(0.2);
  });
});

describe('the same world on every screen (playtest 2026-11-20)', () => {
  it('the host tells everyone when a house is down or back; a guest\'s word on it counts for nothing', () => {
    const { worlds, run, games } = party(2);
    games[0].houseState('100:20', 'rubble');
    games[1].houseState('5:5', 'rubble');
    run(400);
    expect(worlds[1].log).toContain('state 100:20 rubble');
    expect(worlds[2].log).toContain('state 100:20 rubble');
    expect(worlds[2].log).not.toContain('state 5:5 rubble');
  });

  it('a house thrown by one player is lifted and set down on the others\' screens', () => {
    const { worlds, run, games } = party(2);
    games[1].lifted('100:20');
    run(200);
    games[1].landed('100:20', { x: 30, y: 0, z: 4 });
    run(400);
    expect(worlds[0].log).toContain('lift 100:20');
    expect(worlds[2].log).toContain('land 100:20 30');
  });

  it('alone in a co-op session a death is an ordinary one (nobody to revive you; review 2026-11-20)', () => {
    const { games } = party(0);
    expect(games[0].down()).toBe(false);
  });

  it('the host tells everyone what is down every few seconds, so a missed word is put right', () => {
    const { worlds, run } = party(1);
    worlds[0].broken = ['7:7'];
    run(6000);
    expect(worlds[1].log).toContain('reconcile 7:7');
  });

  it('a crater is dug as deep on every screen', () => {
    const { worlds, run, games } = party(1);
    games[0].dig({ t: 'dig', at: [1, 0, 1], r: 2, d: 1.4 });
    run(300);
    expect(worlds[1].log).toContain('dig 1.4');
  });

  it('a player who joins late is told which houses are down', () => {
    const { worlds, run, sessions, hub } = party(1);
    worlds[0].broken = ['100:20'];
    const late = new Session({ transport: hub.connect('LATE', 'H'), role: 'guest', host: 'H', ver: 'v', me: { name: 'Late', hero: 2, rank: 1 }, now: () => hub.now });
    const w = new FakeWorld(() => hub.now, 9, 9);
    const g = new NetGame(late, w);
    late.onStart((info) => g.begin(info));
    for (let t = 0; t < 1200; t += 1000 / 60) { hub.advance(1000 / 60); g.update(1 / 60); run(0); }
    run(400);
    for (let t = 0; t < 600; t += 1000 / 60) { hub.advance(1000 / 60); g.update(1 / 60); }
    expect(w.log).toContain('state 100:20 rubble');
    void sessions;
  });
});

describe('the leaderboard spreads by meeting (playtest 2026-11-20)', () => {
  it('everyone in a session swaps their board with everyone else', () => {
    const { worlds } = party(2);
    worlds.forEach((w, i) => { w.boardLines = [{ id: `p${i}` }]; });
    // (Each machine hears once from each of the other two.)
    for (const w of worlds) expect(w.boardsIn.length).toBe(2);
  });
});

describe('the roster over the wire', () => {
  it('tells the other guests when a guest leaves, by name', () => {
    const { worlds, sessions, run } = party(2);
    run(300);
    sessions[2].leave();
    run(600);
    expect(worlds[1].log).toContain('gone 2');
    expect(worlds[0].toasts).toContain('G1 left');
    expect(worlds[1].toasts).toContain('G1 left');
  });

  it('tells everyone a downed host is back up after a respawn', () => {
    const { worlds, run, games } = party(1, 'duo', { teams: [0, 0] });
    void worlds;
    games[1].downed.add(0);
    games[0].downed.add(0);
    games[0].begin({ mode: 'duo', arena: 'throne', seed: 1, late: false });
    run(400);
    expect(games[1].downed.has(0)).toBe(false);
  });

  it('shows a guest its own death in the feed', () => {
    const { worlds, run, games } = party(1, 'ffa');
    run(3600);
    games[0].pvp({ rival: 1 } as unknown as Enemy, 5000, { x: 1, z: 0 }, 1, 'meteor', null);
    run(300);
    worlds[1].down = true;
    games[1].down();
    run(300);
    expect(worlds[1].feeds.filter((f) => f === '0 meteor 1').length).toBe(1);
  });
});
