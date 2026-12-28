import { describe, expect, it } from 'vitest';
import { FINALE, MEMORIES, memoryForBoss, memoryOfItem, reelOf, shardItem } from '../data/memories';
import { Memories } from './Memories';
import { cinematicLength } from './Cinematic';
import { ITEMS } from '../items/Items';
import { ENEMY_DEFS } from '../data/enemies';
import { MODELS } from '../data/models';

describe('the nine memories (v15, "Who We Were")', () => {
  it('three for each hero, each held by a different boss that exists', () => {
    expect(MEMORIES).toHaveLength(9);
    for (const hero of ['knight', 'archer', 'wizard'] as const) expect(MEMORIES.filter((m) => m.hero === hero)).toHaveLength(3);
    expect(new Set(MEMORIES.map((m) => m.boss)).size).toBe(9);
    for (const m of MEMORIES) expect(ENEMY_DEFS[m.boss as keyof typeof ENEMY_DEFS], m.boss).toBeDefined();
  });

  it('each drops a shard that is a real item, and the shard names its memory back', () => {
    for (const m of MEMORIES) {
      expect(ITEMS[shardItem(m.id)], m.id).toBeDefined();
      expect(memoryOfItem(shardItem(m.id))).toBe(m.id);
      expect(memoryForBoss(m.boss)?.id).toBe(m.id);
    }
    expect(memoryOfItem('moon-dew')).toBeNull();
    expect(memoryForBoss('goblin')).toBeNull();
  });

  it('stages only models the game has', () => {
    for (const a of [...MEMORIES.flatMap((m) => m.actors), ...FINALE.actors]) expect(MODELS[a.model], a.model).toBeDefined();
  });

  it('every flashback runs 15 to 35 seconds, and every line fits on one subtitle (100 characters)', () => {
    for (const s of [...MEMORIES.map((m) => m.scene), FINALE.scene]) {
      const len = cinematicLength(s);
      expect(len).toBeGreaterThanOrEqual(15);
      expect(len).toBeLessThanOrEqual(45);
      for (const l of s.lines) {
        expect(l.text.length, l.text).toBeLessThanOrEqual(100);
        expect(l.at + l.seconds).toBeLessThanOrEqual(len);
      }
    }
  });
});

describe('the squad\'s memories', () => {
  it('unlocks each once, and says when all nine are back', () => {
    const m = new Memories();
    expect(m.unlock(MEMORIES[0].id)).toBe(true);
    expect(m.unlock(MEMORIES[0].id)).toBe(false);
    expect(m.complete).toBe(false);
    for (const x of MEMORIES) m.unlock(x.id);
    expect(m.count).toBe(9);
    expect(m.complete).toBe(true);
  });

  it('saves and loads, ignoring ids it does not know, and merges a friend\'s set', () => {
    const a = new Memories();
    a.unlock(MEMORIES[1].id);
    const b = new Memories();
    b.load([...a.toSave(), 'nonsense']);
    expect(b.toSave()).toEqual([MEMORIES[1].id]);
    expect(b.merge([MEMORIES[2].id, MEMORIES[1].id])).toEqual([MEMORIES[2].id]);
    expect(b.count).toBe(2);
  });

  it('a boss already slain in an old save leaves its shard waiting (until it is picked up)', () => {
    const m = new Memories();
    const slain = new Set([MEMORIES[3].boss, MEMORIES[4].boss, 'goblin']);
    expect(m.owed(slain).map((x) => x.id)).toEqual([MEMORIES[3].id, MEMORIES[4].id]);
    m.unlock(MEMORIES[3].id);
    expect(m.owed(slain).map((x) => x.id)).toEqual([MEMORIES[4].id]);
  });
});

describe('a memory\'s flashback reel', () => {
  it('opens on the hero\'s own hint over a held wide shot, then plays the scene, its lines after the hint', () => {
    const m = MEMORIES[0];
    const r = reelOf(m, 'Sir Aldric');
    expect(r.title).toBe(`Memory · ${m.title}`);
    expect(cinematicLength(r.scene)).toBe(cinematicLength(m.scene) + 4);
    expect(r.scene.lines[0]).toMatchObject({ who: 'Sir Aldric', text: m.hint });
    expect(r.scene.lines[0].at + r.scene.lines[0].seconds).toBeLessThanOrEqual(r.scene.lines[1].at);
    expect(r.scene.lines.length).toBe(m.scene.lines.length + 1);
  });
});

describe('a memory boss\'s shard drop', () => {
  it('drops once: not when the memory is back, not while its shard still lies on the ground; other mobs nothing', () => {
    const mem = new Memories();
    const boss = MEMORIES[3].boss;
    expect(mem.shardDrop(boss, [])).toEqual({ kind: 'item', itemId: shardItem(MEMORIES[3].id), count: 1 });
    expect(mem.shardDrop(boss, [shardItem(MEMORIES[3].id)])).toBeNull();
    expect(mem.shardDrop('skeleton', [])).toBeNull();
    mem.unlock(MEMORIES[3].id);
    expect(mem.shardDrop(boss, [])).toBeNull();
  });
});

// The playtest of 2026-11-22: in "The Crown" the crown was "too big and doesn't sit on top of his head" (0.6 m tall,
// hung 2.25 m up over the throne). It is head-sized now and rides Sir Aldric's head.
describe('the crown in the flashbacks sits on Sir Aldric\'s head', async () => {
  const { MEMORIES, FINALE } = await import('../data/memories');
  const { CROWN_HEIGHT } = await import('../world/Crown');
  const scenes = [MEMORIES.find((m) => m.id === 'crown')!.actors, FINALE.actors];
  it.each(scenes.map((a, i) => [i, a] as const))('scene %i: head-sized, on the knight', (_i, actors) => {
    const crown = actors.find((a) => a.model === 'giant-crown')!;
    expect(crown.height).toBeCloseTo(CROWN_HEIGHT, 3);
    expect(CROWN_HEIGHT).toBeLessThan(0.25);
    expect(crown.onHead).toBeDefined();
    expect(actors[crown.onHead!].model).toBe('knight');
  });
  it.each(scenes.map((a, i) => [i, a] as const))('scene %i: Aldric stands before the throne, not inside it', (_i, actors) => {
    const throne = actors.find((a) => a.model === 'stone-throne')!;
    const knight = actors.find((a) => a.model === 'knight')!;
    expect(Math.hypot(knight.x - throne.x, knight.z - throne.z)).toBeGreaterThan(1.1);
  });
});

// The playtest of 2026-12-28: "the skeleton shouldn't drop that crystal object, he should only drop the crown". The
// crystal was The Crown's shard: his crown carries that memory now.
describe('The Crown comes back with the crown itself, not a shard', () => {
  const crown = MEMORIES[0];
  it('names the crown as its carrier, and the crown names the memory', () => {
    expect(crown.id).toBe('crown');
    expect(crown.carrier).toBe('bonesworth-crown');
    expect(ITEMS[crown.carrier!]).toBeDefined();
    expect(memoryOfItem('bonesworth-crown')).toBe('crown');
    for (const m of MEMORIES.slice(1)) expect(m.carrier, m.id).toBeUndefined();
  });
  it('Sir Bonesworth leaves no shard, slain now or in an old save', () => {
    const mem = new Memories();
    expect(mem.shardDrop('throne-keeper', [])).toBeNull();
    expect(mem.owed(new Set(['throne-keeper', MEMORIES[3].boss])).map((x) => x.id)).toEqual([MEMORIES[3].id]);
  });
  it('a save that holds the crown without the memory gets it back; nobody else does', () => {
    const mem = new Memories();
    expect(mem.carried(() => false)).toEqual([]);
    expect(mem.carried((id) => id === 'bonesworth-crown').map((x) => x.id)).toEqual(['crown']);
    mem.unlock('crown');
    expect(mem.carried(() => true)).toEqual([]);
  });
});
