import { describe, expect, it } from 'vitest';
import { ENEMY_DEFS, ORBIT_SHOT } from './enemies';

describe('Old Hollowstaff', () => {
  const d = ENEMY_DEFS['diamond-wizard'];
  it('has moonsap cups circling him, not diamonds', () => {
    expect(d.orbit).toEqual({ model: 'lean-cup', count: 9 });
    expect(d.title).not.toMatch(/diamond/i);
  });
  it('throws the cup nearest you as a cup (the thrown double cup, moonsap and all)', () => {
    expect(ORBIT_SHOT[d.orbit!.model]).toBe('cup');
  });
});

describe('the Sunken City\'s water boss (the playtest of 2026-11-13: "some sort of water boss near this building")', async () => {
  const { ENEMY_SPAWNS } = await import('./enemies');
  const { MODELS } = await import('./models');
  const { SUNKEN } = await import('./world');
  const { summonKind } = await import('../combat/summon');
  const church = { x: SUNKEN.x, z: -116 };
  const boss = ENEMY_SPAWNS.find((s) => ENEMY_DEFS[s.kind].boss && ENEMY_DEFS[s.kind].element === 'tide' && Math.hypot(s.x - church.x, s.z - church.z) < 25);

  it('swims round the drowned church', () => {
    expect(boss).toBeDefined();
    const d = ENEMY_DEFS[boss!.kind];
    expect(d.flying).toBe(true);
    expect(boss!.patrol?.length).toBeGreaterThan(2);
    for (const [x, z] of boss!.patrol!) expect(Math.hypot(x - church.x, z - church.z)).toBeLessThan(30);
    // Every leg keeps the octopus's arms clear of the church (its collider reaches ~9.7 m from the middle: the review).
    const reach = d.bodyRadius + 0.5;
    const P = boss!.patrol!;
    for (let i = 0; i < P.length; i++) {
      const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length];
      for (let t = 0; t <= 1; t += 0.05) expect(Math.hypot(ax + (bx - ax) * t - church.x, az + (bz - az) * t - church.z), `leg ${i} at ${t}`).toBeGreaterThan(9.7 + reach);
    }
  });

  it('is a massive octopus reborn (2026-11-21): the crowned king, eight long arms on bone chains', () => {
    const d = ENEMY_DEFS[boss!.kind];
    expect(boss!.kind).toBe('octopus');
    expect(MODELS.octopus.file).toBe('gerald-body.glb');
    expect(d.name).toBe('Big Gerald');
    expect(d.arms).toBe('gerald-tentacle');
    expect(MODELS['gerald-tentacle']).toBeTruthy();
    expect(d.tentacles).toBeFalsy();
    expect(d.bodyRadius * 2).toBeGreaterThan(9);
  });

  it('fights in three phases: slams and grabs; then ink and the floor\'s arms; then enraged grabs', () => {
    const d = ENEMY_DEFS[boss!.kind];
    const at = (p: number) => d.attacks!.filter((a) => (a.from ?? 1) <= p);
    const w = (p: number, k: string) => at(p).filter((a) => a.kind === k).reduce((t, a) => t + a.weight, 0);
    expect(at(1).map((a) => a.kind)).toEqual(expect.arrayContaining(['tentacle', 'seize']));
    for (const k of ['ink', 'erupt']) { expect(w(1, k)).toBe(0); expect(w(2, k)).toBeGreaterThan(0); }
    expect(w(3, 'seize')).toBeGreaterThan(w(2, 'seize') * 2);
  });

  it('fights with its arms and ink alone, never thrown junk (the playtest of 2026-11-22)', () => {
    const d = ENEMY_DEFS[boss!.kind];
    expect(d.attacks!.map((a) => a.kind)).toEqual(expect.arrayContaining(['tentacle', 'ink', 'seize', 'erupt']));
    for (const k of ['volley', 'diamond', 'whirlpool', 'summon']) expect(d.attacks!.map((a) => a.kind)).not.toContain(k);
    expect(d.orbit).toBeUndefined();
    expect(ORBIT_SHOT.barrel).toBe('prop');
  });

  it('calls the city\'s anglers to help, not island beasts', () => {
    expect(summonKind(boss!.kind)).toBe('angler');
    expect(summonKind('lurker')).toBe('beast');
    expect(summonKind('rift-king')).toBe('styro-ghoul');
  });
});

describe('armed guards (playtest 2026-11-18, round 4: "swinging nothing", "need weapons, not empty hands")', async () => {
  const { MODELS } = await import('./models');
  it('the Crystal Sentry, the chain-mail knight and the Castle Fishguard hold a pole weapon, seated for a hand bone', () => {
    for (const id of ['crystalsentry', 'mail-knight', 'fish-guard']) {
      const held = MODELS[id].held;
      expect(held, id).toBeDefined();
      // A Mixamo hand's +Y runs along the fingers: the shaft must be turned across the fist, not out of it.
      expect(Math.abs(held!.grip?.rx ?? 0), id).toBeGreaterThan(1);
    }
  });
});

describe('the moon-shell snail can be fought (playtest 2026-11-18, round 4: "should be attackable and have health")', async () => {
  const { ENEMY_DEFS, ENEMY_SPAWNS } = await import('./enemies');
  const { LAYOUT } = await import('./world');
  it('is a boss with health whose body is the walking snail (a proxy: no model of its own), never lifted, never blocking', () => {
    const d = ENEMY_DEFS.moonsnail;
    expect(d.boss).toBe(true);
    expect(d.maxHp).toBeGreaterThan(5000);
    expect(d.body).toBe('proxy');
    expect(d.passive).toBe(true);
    expect(d.speed).toBe(0);
    const sp = ENEMY_SPAWNS.filter((s) => s.kind === 'moonsnail');
    expect(sp.length).toBe(1);
    expect([sp[0].x, sp[0].z]).toEqual(LAYOUT.colossusPath[0]);
  });
});

describe('the crocodiles live in the river (the playtest of 2026-11-21: not by the Marsh Sovereign\'s mud)', () => {
  it('every croc spawns in the channel, placed exactly, and swims at the water line', async () => {
    const { ENEMY_SPAWNS } = await import('./enemies');
    const { riverDistance, RIVER_LEVEL } = await import('../world/Terrain');
    const crocs = ENEMY_SPAWNS.filter((s) => s.kind === 'croc');
    expect(crocs.length).toBeGreaterThanOrEqual(6);
    for (const c of crocs) {
      expect(riverDistance(c.x, c.z), `croc at ${c.x}, ${c.z}`).toBeLessThan(3);
      expect(c.exact).toBe(true);
    }
    expect(ENEMY_DEFS.croc.floatAt).toBe(RIVER_LEVEL);
  });
});

describe('the crocodiles lie on the riverbed (the playtest of 2026-11-22: "at the bottom of the river, not at the top")', () => {
  it('a calm croc rests on the bed; a roused one rises until only its eyes are out; on land it walks the ground', async () => {
    const { lurkLevel } = await import('../combat/Enemy');
    const { RIVER_LEVEL, RIVER_FLOOR } = await import('../world/Terrain');
    const d = ENEMY_DEFS.croc;
    expect(d.lurk).toBeDefined();
    expect(lurkLevel(d, false, RIVER_FLOOR)).toBe(RIVER_FLOOR);
    const up = lurkLevel(d, true, RIVER_FLOOR);
    // Its back under the water line, its head (the top 0.2 m of its 0.7 m) above it.
    expect(up + d.height).toBeGreaterThan(RIVER_LEVEL);
    expect(up + d.height - 0.3).toBeLessThan(RIVER_LEVEL);
    expect(lurkLevel(d, true, 3)).toBe(3);
    expect(lurkLevel(d, false, 3)).toBe(3);
  });
  it('each croc cruises a stretch of the river while nobody is near', async () => {
    const { ENEMY_SPAWNS } = await import('./enemies');
    const { riverDistance } = await import('../world/Terrain');
    for (const c of ENEMY_SPAWNS.filter((s) => s.kind === 'croc')) {
      expect(c.patrol?.length, `croc at ${c.x}, ${c.z}`).toBeGreaterThanOrEqual(2);
      for (const [x, z] of c.patrol!) expect(riverDistance(x, z)).toBeLessThan(3);
    }
  });
});

describe('Sir Bonesworth off his throne (round 2 of the co-op playtest, 2026-11-21)', () => {
  const d = ENEMY_DEFS['throne-keeper'];
  it('one hit breaks him into bones; he drops his crown and nothing else (no coins: the playtest of 2026-12-28), one roll per player', () => {
    expect(d.maxHp).toBe(1);
    expect(d.shards).toEqual([0, 0]);
    expect(d.collapse).toBe(true);
    expect(d.boss).toBeFalsy();
    expect(d.drops).toEqual([{ itemId: 'bonesworth-crown', chance: 1 }]);
    expect(d.name).toMatch(/Bonesworth/);
  });
  it('winds his kick up slowly and never comes back by himself', () => {
    expect(d.brain.windup).toBeGreaterThanOrEqual(1);
    expect(d.seated).toBeFalsy();
    expect(d.respawn).toBeGreaterThan(1e5);
  });
});
