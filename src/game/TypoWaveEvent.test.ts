import { describe, expect, it } from 'vitest';
import { RUNNER, spawnGate, type SpawnGate } from '../combat/Typos';
import { ENEMY_DEFS, type EnemyDef, type TypoKind } from '../data/enemies';
import { ASCII } from '../data/world';
import { COOLDOWN, DOOR, HUNT, REWARD, RING, SPAWNS, TYPO_CAP, WARNING } from './TypoWave';
import { KNOCK, TypoWaveEvent, type TypoWaveDeps } from './TypoWaveEvent';

interface Mob { alive: boolean; def: EnemyDef; x: number; z: number; hunt: number; born: number }
const IN = { x: ASCII.x, z: ASCII.z + 30 }, OUT = { x: 0, z: 40 };

/**
 * The event against a stand-in fight that runs the wave's pack by the real gate: each typo called up lives `life`
 * seconds. `step(seconds)` plays on; everything the driver did is kept.
 */
function setup(o: { coop?: boolean; guest?: boolean; versus?: boolean; quality?: 'high' | 'low'; has?: (k: TypoKind) => boolean; life?: number } = {}) {
  const pack: Mob[] = [], made: Mob[] = [];
  const gate: SpawnGate = { wait: 0 };
  const flags = { coop: !!o.coop, guest: !!o.guest, versus: !!o.versus };
  const players = [{ ...IN, down: false }];
  const said: string[] = [], sent: Array<[string, number[] | undefined]> = [], paid: number[] = [], given: string[] = [], rings: number[][] = [], sounds: string[] = [];
  let now = 0, most = 0, ended = 0, cancels = 0, ground: unknown = null;
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const alive = () => pack.filter((e) => e.alive).length;
  const combat: TypoWaveDeps['combat'] = {
    onWaveCancel: null,
    beginWave(g) { ground = g; pack.length = 0; gate.wait = 0; },
    waveStep(dt, cap, every, make) {
      if (!make || !spawnGate(gate, dt, alive(), cap, every)) return null;
      const e = make() as Mob | null;
      if (e) pack.push(e);
      return e;
    },
    get waveAlive() { return alive(); },
    endWave() { ended++; pack.length = 0; ground = null; },
    cancelWave() { if (!ground && !pack.length) return; ground = null; pack.length = 0; cancels++; combat.onWaveCancel?.(); },
    callUp(def, x, z, hunt) { const e: Mob = { alive: true, def, x, z, hunt, born: now }; made.push(e); return e; },
    fireRing(x, z, r, count) { rings.push([x, z, r, count]); },
  };
  const ev = new TypoWaveEvent({
    combat, hud: { announce: (t) => { said.push(t); } }, has: o.has ?? (() => true), players: () => players, quality: () => o.quality ?? 'high',
    coop: () => flags.coop, guest: () => flags.guest, versus: () => flags.versus, send: (st, at) => { sent.push([st, at]); },
    pay: (n) => { paid.push(n); }, give: (id) => { given.push(id); }, sound: (what) => { sounds.push(what); }, rnd,
  });
  const life = o.life ?? 20;
  const step = (seconds: number, dt = 1 / 30) => {
    for (let t = 0; t < seconds - 1e-9; t += dt) {
      now += dt;
      for (const e of pack) if (e.alive && now - e.born >= life) e.alive = false;
      ev.update(dt);
      most = Math.max(most, alive());
    }
  };
  return { ev, step, players, flags, made, pack, said, sent, paid, given, rings, sounds, most: () => most, ended: () => ended, cancels: () => cancels, ground: () => ground, combat };
}

describe('the church door', () => {
  it('answers a knock when the typos have a body to wear, never in a PvP match', () => {
    expect(setup().ev.label()).toBe(KNOCK);
    expect(KNOCK).toBe('Knock on the church door');
    expect(setup({ has: () => false }).ev.label()).toBeNull();
    expect(setup({ versus: true }).ev.label()).toBeNull();
    // (Only the striped body made yet: enough.)
    expect(setup({ has: (k) => k === 'typo-teal' }).ev.label()).toBe(KNOCK);
  });

  it('without a body made the knock does nothing; in a match neither', () => {
    for (const s of [setup({ has: () => false }), setup({ versus: true })]) {
      s.ev.knock();
      s.step(10);
      expect(s.made.length).toBe(0);
      expect(s.ev.wave.active).toBe(false);
      expect(s.ground()).toBeNull();
    }
  });
});

describe('the typo wave, alone', () => {
  it('a knock, a 5 s warning, three waves down the street, a ring of fire and the purse', () => {
    const s = setup();
    s.ev.knock();
    expect(s.ev.label()).toBeNull();
    expect(s.ground()).toEqual({ x: ASCII.x, z: ASCII.z, r: ASCII.radius });
    expect(s.said.length).toBe(1);
    expect(s.sounds).toEqual(['knock']);
    s.step(WARNING - 0.2);
    expect(s.made.length).toBe(0);
    s.step(1);
    expect(s.made.length).toBeGreaterThan(0);
    expect(s.said.at(-1)).toMatch(/wave 1 of 3/i);
    for (let t = 0; t < 400 && !s.paid.length; t++) s.step(1);
    // Sixty came, twenty of them running, in the shirts there are bodies for, out of the church's three places.
    expect(s.made.length).toBe(60);
    expect(s.made.filter((e) => e.def.runner).length).toBe(20);
    for (const e of s.made) {
      expect(e.def.speed).toBe(e.def.runner ? RUNNER.speed : ENEMY_DEFS.typo.speed);
      expect(e.hunt).toBe(HUNT);
      expect(Math.min(...SPAWNS.map((p) => Math.hypot(p.x - e.x, p.z - e.z)))).toBeLessThan(1.2);
    }
    for (const p of SPAWNS) expect(s.made.filter((e) => Math.hypot(p.x - e.x, p.z - e.z) < 1.2).length).toBe(20);
    expect(new Set(s.made.map((e) => e.def.kind)).size).toBe(5);
    expect(s.most()).toBe(TYPO_CAP.high);
    expect(s.said.filter((t) => /wave \d of 3/i.test(t)).length).toBe(3);
    // Won: the pack let go (its dead burn away where they lie), the reward once.
    expect(s.ended()).toBe(1);
    expect(s.cancels()).toBe(0);
    expect(s.paid).toEqual([REWARD.coins]);
    expect(s.given).toEqual([REWARD.item]);
    expect(s.rings).toEqual([[IN.x, IN.z, RING.r, RING.count]]);
    expect(s.sounds.at(-1)).toBe('won');
    expect(s.ev.tracker()).toEqual([]);
    // The door is quiet five minutes.
    expect(s.ev.label()).toBeNull();
    s.step(COOLDOWN.won - 60, 0.5);
    expect(s.ev.label()).toBeNull();
    s.step(120, 0.5);
    expect(s.ev.label()).toBe(KNOCK);
    expect(s.paid.length).toBe(1);
  });

  it('twelve at a time on Low, sixteen with friends in', () => {
    const low = setup({ quality: 'low' });
    low.ev.knock(); low.step(500);
    expect(low.most()).toBe(TYPO_CAP.low);
    expect(low.made.length).toBe(60);
    const coop = setup({ coop: true });
    coop.ev.knock(); coop.step(500);
    expect(coop.most()).toBe(TYPO_CAP.coop);
    expect(coop.made.length).toBe(60);
  });

  it('only the bodies that are made come: the striped one alone gives its three shirts', () => {
    const s = setup({ has: (k) => ENEMY_DEFS[k].model === 'typo-stripe' });
    s.ev.knock(); s.step(400);
    expect(s.made.length).toBe(60);
    expect([...new Set(s.made.map((e) => e.def.kind))].sort()).toEqual(['typo', 'typo-gold', 'typo-teal']);
  });

  it('a row on the tracker: the warning counted down, then each wave and how many are left of it', () => {
    const s = setup({ life: 1e9 });
    expect(s.ev.tracker()).toEqual([]);
    s.ev.knock();
    s.step(1);
    expect(s.ev.tracker()).toEqual([{ title: 'The typo wave', objective: 'They are coming · 4' }]);
    s.step(WARNING - 0.9);
    expect(s.ev.tracker()[0].objective).toBe('Wave 1 of 3 · 5 left');
    s.step(6);
    expect(s.made.length).toBe(5);
    expect(s.ev.tracker()[0].objective).toBe('Wave 1 of 3 · 5 left');
    s.pack[0].alive = false; s.pack[1].alive = false;
    s.step(0.1);
    expect(s.ev.tracker()[0].objective).toBe('Wave 1 of 3 · 3 left');
    for (const e of s.pack) e.alive = false;
    s.step(0.2);
    expect(s.ev.tracker()[0].objective).toBe('Wave 2 of 3 is coming');
    // (Seen only from inside the realm.)
    s.players[0].x = OUT.x; s.players[0].z = OUT.z;
    expect(s.ev.tracker()).toEqual([]);
  });

  it('leaving the realm ends it: the pack is taken away, and the door answers again in 45 s', () => {
    const s = setup();
    s.ev.knock(); s.step(12);
    expect(s.made.length).toBeGreaterThan(3);
    s.players[0].x = OUT.x; s.players[0].z = OUT.z;
    s.step(0.2);
    expect(s.cancels()).toBe(1);
    expect(s.ev.wave.active).toBe(false);
    expect(s.paid).toEqual([]);
    expect(s.sent.filter(([st]) => st === 'failed').length).toBe(1);
    s.players[0].x = IN.x; s.players[0].z = IN.z;
    expect(s.ev.label()).toBeNull();
    s.step(COOLDOWN.failed - 2, 0.5);
    expect(s.ev.label()).toBeNull();
    s.step(4, 0.5);
    expect(s.ev.label()).toBe(KNOCK);
    const before = s.made.length;
    s.ev.knock(); s.step(WARNING + 2);
    expect(s.made.length).toBeGreaterThan(before);
  });

  it('cancelled from the fight (the fog took the party, a match began): lost, said once', () => {
    const s = setup();
    s.ev.knock(); s.step(10);
    s.combat.cancelWave();
    expect(s.ev.wave.active).toBe(false);
    expect(s.ev.wave.left).toBeCloseTo(COOLDOWN.failed, 0);
    s.step(1);
    expect(s.sent.filter(([st]) => st === 'failed').length).toBe(1);
    expect(s.cancels()).toBe(1);
    const n = s.made.length;
    s.step(5);
    expect(s.made.length).toBe(n);
  });
});

describe('the typo wave with friends', () => {
  it('a guest\'s knock asks the host; the guest spawns nothing and runs no wave of its own', () => {
    const s = setup({ coop: true, guest: true });
    expect(s.ev.label()).toBe(KNOCK);
    s.ev.knock();
    expect(s.sent).toEqual([['challenge', undefined]]);
    s.step(30);
    expect(s.made.length).toBe(0);
    expect(s.ev.wave.active).toBe(false);
    expect(s.ground()).toBeNull();
  });

  it('the host starts it for a guest who asked, and tells everyone each step of it', () => {
    const s = setup({ coop: true, life: 1e9 });
    s.ev.worldEvent('challenge');
    expect(s.ev.wave.active).toBe(true);
    expect(s.sent[0]).toEqual(['warn', undefined]);
    s.step(WARNING + 4);
    const waves = s.sent.filter(([st]) => st === 'wave');
    expect(waves[0]).toEqual(['wave', [1, 5]]);
    for (const e of s.pack.slice(0, 3)) e.alive = false;
    s.step(1);
    expect(s.sent.filter(([st]) => st === 'wave').at(-1)).toEqual(['wave', [1, 2]]);
    // (A count that has not moved is not said again.)
    const n = s.sent.length;
    s.step(3);
    expect(s.sent.length).toBe(n);
  });

  // The review of 2026-12-27: the text world drains while a wave is on, and a guest runs no wave of its own, so its
  // world kept its colours through the warning and every rest.
  it('whether a wave is on: the host by its own wave, a guest by what the host has told it', () => {
    const guest = setup({ coop: true, guest: true });
    expect(guest.ev.on).toBe(false);
    guest.ev.worldEvent('warn');
    expect(guest.ev.on).toBe(true);
    guest.ev.worldEvent('wave', [1, 5]);
    expect(guest.ev.on).toBe(true);
    guest.ev.worldEvent('won');
    expect(guest.ev.on).toBe(false);
    const host = setup();
    expect(host.ev.on).toBe(false);
    host.ev.knock();
    expect(host.ev.on).toBe(true);
  });
  it('a knock while the door is quiet: the host says how long, and the guest\'s prompt waits that long', () => {
    const host = setup({ coop: true, life: 0.5 });
    host.ev.knock(); host.step(200);
    expect(host.ev.wave.phase).toBe('cooldown');
    host.sent.length = 0;
    host.ev.worldEvent('challenge');
    expect(host.sent.length).toBe(1);
    expect(host.sent[0][0]).toBe('quiet');
    const left = host.sent[0][1]![0];
    expect(left).toBeGreaterThan(60);
    expect(left).toBeLessThanOrEqual(COOLDOWN.won);
    const guest = setup({ coop: true, guest: true });
    guest.ev.worldEvent('quiet', [40]);
    expect(guest.ev.label()).toBeNull();
    guest.step(39, 0.5);
    expect(guest.ev.label()).toBeNull();
    guest.step(2, 0.5);
    expect(guest.ev.label()).toBe(KNOCK);
  });

  it('a guest follows the host\'s wave: the banners, the row, and at the win the ring and the purse, once', () => {
    const s = setup({ coop: true, guest: true });
    s.ev.worldEvent('warn');
    expect(s.ev.tracker()).toEqual([{ title: 'The typo wave', objective: 'They are coming' }]);
    expect(s.ev.label()).toBeNull();
    s.ev.worldEvent('wave', [1, 5]);
    expect(s.said.at(-1)).toMatch(/wave 1 of 3/i);
    s.ev.worldEvent('wave', [1, 3]);
    expect(s.ev.tracker()[0].objective).toBe('Wave 1 of 3 · 3 left');
    expect(s.said.filter((t) => /wave 1 of 3/i.test(t)).length).toBe(1);
    s.ev.worldEvent('wave', [3, 40]);
    expect(s.said.at(-1)).toMatch(/wave 3 of 3/i);
    s.ev.worldEvent('won');
    expect(s.paid).toEqual([REWARD.coins]);
    expect(s.given).toEqual([REWARD.item]);
    expect(s.rings.length).toBe(1);
    expect(s.ev.tracker()).toEqual([]);
    // Told again (a kept word replayed): nothing more.
    s.ev.worldEvent('won');
    expect(s.paid.length).toBe(1);
    // The host's door is quiet now, and so is this prompt.
    expect(s.ev.label()).toBeNull();
    expect(s.made.length).toBe(0);
  });

  it('a late joiner told of a win they missed is paid nothing; told of a wave still on, they see it', () => {
    const missed = setup({ coop: true, guest: true });
    missed.ev.worldEvent('won');
    expect(missed.paid).toEqual([]);
    expect(missed.rings).toEqual([]);
    expect(missed.ev.label()).toBe(KNOCK);
    const on = setup({ coop: true, guest: true });
    on.ev.worldEvent('wave', [2, 9]);
    expect(on.ev.tracker()[0].objective).toBe('Wave 2 of 3 · 9 left');
  });

  it('a friend far from the realm at the win is paid nothing; lost, the guest\'s row goes', () => {
    const away = setup({ coop: true, guest: true });
    away.players[0].x = OUT.x; away.players[0].z = OUT.z;
    away.ev.worldEvent('wave', [3, 2]);
    expect(away.ev.tracker()).toEqual([]);
    away.ev.worldEvent('won');
    expect(away.paid).toEqual([]);
    const lost = setup({ coop: true, guest: true });
    lost.ev.worldEvent('wave', [2, 9]);
    lost.ev.worldEvent('failed');
    expect(lost.ev.tracker()).toEqual([]);
    expect(lost.paid).toEqual([]);
    lost.step(COOLDOWN.failed + 1, 0.5);
    expect(lost.ev.label()).toBe(KNOCK);
  });

  it('garbage from the wire changes nothing', () => {
    const s = setup({ coop: true, guest: true });
    s.ev.worldEvent('wave', [Number.NaN, 5]);
    s.ev.worldEvent('wave', [9, -3]);
    s.ev.worldEvent('wave');
    s.ev.worldEvent('quiet', [-5]);
    s.ev.worldEvent('nonsense');
    expect(s.ev.tracker()).toEqual([]);
    expect(s.ev.label()).toBe(KNOCK);
  });

  it('it goes on while any friend still stands in the realm, though the host has left it; the host is not paid', () => {
    const s = setup({ coop: true });
    s.players.push({ ...IN, down: false });
    s.ev.knock(); s.step(10);
    s.players[0].x = OUT.x; s.players[0].z = OUT.z;
    s.step(400);
    expect(s.made.length).toBe(60);
    expect(s.cancels()).toBe(0);
    expect(s.sent.at(-1)![0]).toBe('won');
    expect(s.paid).toEqual([]);
  });

  it('a host who is not in the Gorge gets none of a wave a guest knocked for: no banner, no sound (review 5)', () => {
    /** The host far off, a friend in the realm who knocks. */
    const away = (life: number) => {
      const s = setup({ coop: true, life });
      s.players[0].x = OUT.x; s.players[0].z = OUT.z;
      s.players.push({ ...IN, down: false });
      s.ev.worldEvent('challenge');
      expect(s.ev.wave.active).toBe(true);
      return s;
    };
    // Won by the friend: the warning, three waves and the win, all told to the session, none of it on this screen.
    const won = away(0.5);
    won.step(400);
    expect(won.sent.filter(([st]) => st === 'wave').length).toBeGreaterThanOrEqual(3);
    expect(won.sent.at(-1)![0]).toBe('won');
    expect(won.said).toEqual([]);
    expect(won.sounds).toEqual([]);
    expect(won.paid).toEqual([]);
    // Lost by the friend (down, alone in there): the same.
    const lost = away(1e9);
    lost.step(WARNING + 4);
    lost.players[1].down = true;
    lost.step(0.2);
    expect(lost.ev.wave.active).toBe(false);
    expect(lost.sent.at(-1)![0]).toBe('failed');
    expect(lost.said).toEqual([]);
    expect(lost.sounds).toEqual([]);
  });

  it('a host in the Gorge hears and reads a wave a guest knocked for; alone, walking out of it still says it is lost', () => {
    const s = setup({ coop: true, life: 1e9 });
    s.players.push({ ...IN, down: false });
    s.ev.worldEvent('challenge');
    expect(s.sounds).toEqual(['knock']);
    expect(s.said.length).toBe(1);
    s.step(WARNING + 1);
    expect(s.sounds).toEqual(['knock', 'wave']);
    expect(s.said.at(-1)).toMatch(/wave 1 of 3/i);
    s.players[0].down = true; s.players[1].down = true;
    s.step(0.2);
    expect(s.sounds.at(-1)).toBe('lost');
    expect(s.said.at(-1)).toMatch(/go back under the church/i);
    // (Alone the wave is this hero's own: the portal out of the realm ends it, and they are told so where they come out.)
    const alone = setup();
    alone.ev.knock(); alone.step(WARNING + 2);
    alone.players[0].x = OUT.x; alone.players[0].z = OUT.z;
    alone.step(0.2);
    expect(alone.sounds.at(-1)).toBe('lost');
    expect(alone.said.at(-1)).toMatch(/go back under the church/i);
  });

  it('everyone in the realm down is a wipe: lost', () => {
    const s = setup({ coop: true });
    s.players.push({ ...IN, down: false });
    s.ev.knock(); s.step(10);
    s.players[1].down = true;
    s.step(1);
    expect(s.ev.wave.active).toBe(true);
    s.players[0].down = true;
    s.step(0.2);
    expect(s.ev.wave.active).toBe(false);
    expect(s.cancels()).toBe(1);
  });

  it('a guest who is alone again (the session over) drops the host\'s wave and can knock for themselves', () => {
    const s = setup({ coop: true, guest: true });
    s.ev.worldEvent('wave', [2, 9]);
    s.flags.guest = false; s.flags.coop = false;
    s.step(0.1);
    expect(s.ev.tracker()).toEqual([]);
    expect(s.ev.label()).toBe(KNOCK);
    s.ev.knock();
    expect(s.ev.wave.active).toBe(true);
  });

  it('the door stands where the church\'s is', () => {
    expect(Math.hypot(DOOR.x - ASCII.x, DOOR.z - (ASCII.z + 58))).toBeLessThan(11.5);
  });
});
