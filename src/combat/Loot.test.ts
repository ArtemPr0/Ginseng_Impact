import { describe, expect, it, vi } from 'vitest';

// (The glow sprites paint on a canvas; a plain sprite stands in outside the browser.)
vi.mock('../render/Glow', async () => { const { Sprite } = await import('three'); return { glowSprite: (color: number) => { const sp = new Sprite(); sp.userData.glow = color; return sp; } }; });
import { LootField, rollDrops, validDrop, type ItemDrop } from './Loot';
import { BoxGeometry, CylinderGeometry, type Mesh, type MeshStandardMaterial, OctahedronGeometry, Scene, Vector3 } from 'three';
import { itemGlow } from '../items/ItemLooks';
import { AFFIX_TOKENS, ITEMS, rollAffix } from '../items/Items';

/** mulberry32: a small seeded generator for repeatable rolls. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = Object.values(AFFIX_TOKENS).map((t) => `of the ${t}`);
const lineCount = (a: { atk?: number; hp?: number; crit?: number } | undefined) => a ? ['atk', 'hp', 'crit'].filter((k) => a[k as 'atk' | 'hp' | 'crit'] !== undefined).length : 0;

describe('rollDrops', () => {
  it('always yields shards in range and items by chance', () => {
    const seq = [0.5, 0.1, 0.9];
    let i = 0;
    const rnd = () => seq[i++ % seq.length];
    const drops = rollDrops([{ itemId: 'beast-fang', chance: 0.5 }, { itemId: 'moon-dew', chance: 0.5 }], [10, 20], rnd);
    expect(drops[0]).toEqual({ kind: 'shards', amount: 15 });
    expect(drops.slice(1)).toEqual([{ kind: 'item', itemId: 'beast-fang', count: 1 }]);
  });

  it('guaranteed drops always appear, and a mythic weapon comes with its lines', () => {
    const drops = rollDrops([{ itemId: 'glacier-maul', chance: 1 }], [0, 0], () => 0.999);
    expect(drops).toHaveLength(1);
    expect(drops[0]).toMatchObject({ kind: 'item', itemId: 'glacier-maul', count: 1 });
    const affix = (drops[0] as ItemDrop).affix!;
    expect(affix.element).toBe('astral');
    expect(affix.name).toBe('of the Astral');
    expect(lineCount(affix)).toBe(2);
  });

  it('still works without a generator (the old call form)', () => {
    const drops = rollDrops([{ itemId: 'moon-dew', chance: 1 }], [5, 5]);
    expect(drops).toEqual([{ kind: 'shards', amount: 5 }, { kind: 'item', itemId: 'moon-dew', count: 1 }]);
  });

  it('rolls the same drops for the same seed, different ones for another', () => {
    const table = [{ itemId: 'glacier-maul', chance: 1 }, { itemId: 'witch-staff', chance: 0.7 }, { itemId: 'beast-fang', chance: 0.6 }];
    const a = rollDrops(table, [10, 60], seeded(7));
    expect(a).toEqual(rollDrops(table, [10, 60], seeded(7)));
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(rollDrops(table, [10, 60], seeded(8))));
  });

  it('gives weapons an affix by rarity and materials none', () => {
    const byRarity: Record<number, string> = { 1: 'travelers-blade', 2: 'witch-staff', 3: 'crown-blade', 4: 'glacier-maul' };
    for (let seed = 1; seed <= 40; seed++) {
      for (const [rarity, itemId] of Object.entries(byRarity)) {
        const drop = rollDrops([{ itemId, chance: 1 }], [0, 0], seeded(seed))[0] as ItemDrop;
        expect(drop.kind).toBe('item');
        expect(ITEMS[itemId].rarity).toBe(Number(rarity));
        const a = drop.affix;
        if (rarity === '1') { expect(a).toBeUndefined(); continue; }
        expect(a).toBeDefined();
        expect(NAMES).toContain(a!.name);
        expect(lineCount(a)).toBe(rarity === '2' ? 1 : 2);
        if (rarity === '4') {
          expect(a!.element).toBeDefined();
          expect(a!.name).toBe(`of the ${AFFIX_TOKENS[a!.element!]}`);
        } else expect(a!.element).toBeUndefined();
        if (a!.atk !== undefined) { expect(a!.atk).toBeGreaterThanOrEqual(4); expect(a!.atk).toBeLessThanOrEqual(rarity === '4' ? 24 : rarity === '3' ? 18 : 12); }
        if (a!.hp !== undefined) { expect(a!.hp).toBeGreaterThanOrEqual(40); expect(a!.hp).toBeLessThanOrEqual(160); expect(a!.hp % 10).toBe(0); }
        if (a!.crit !== undefined) { expect(a!.crit).toBeGreaterThanOrEqual(0.03); expect(a!.crit).toBeLessThanOrEqual(0.08); }
      }
      const fang = rollDrops([{ itemId: 'warden-antler', chance: 1 }, { itemId: 'rot-salve', chance: 1 }], [0, 0], seeded(seed));
      expect(fang).toEqual([{ kind: 'item', itemId: 'warden-antler', count: 1 }, { kind: 'item', itemId: 'rot-salve', count: 1 }]);
    }
  });
});

describe('rollAffix', () => {
  it('rolls nothing for a common item', () => {
    expect(rollAffix(1, () => 0.5)).toBeNull();
    expect(rollAffix(0, () => 0.5)).toBeNull();
  });

  it('follows the generator exactly', () => {
    // Everything at the bottom of its range: the first token, the attack line at its floor.
    expect(rollAffix(2, () => 0)).toEqual({ name: 'of the Moon', atk: 4 });
    expect(rollAffix(3, () => 0)).toEqual({ name: 'of the Moon', atk: 6, hp: 40 });
    expect(rollAffix(4, () => 0)).toEqual({ name: 'of the Moon', element: 'lunar', atk: 8, hp: 40 });
    // And at the top: the last token, the crit line then the HP line, at their ceilings.
    expect(rollAffix(2, () => 0.999999)).toEqual({ name: 'of the Astral', crit: 0.08 });
    expect(rollAffix(4, () => 0.999999)).toEqual({ name: 'of the Astral', element: 'astral', crit: 0.08, hp: 160 });
    // The same sequence twice rolls the same affix.
    expect(rollAffix(4, seeded(99))).toEqual(rollAffix(4, seeded(99)));
  });

  it('never rolls the same line twice', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const a = rollAffix(4, seeded(seed))!;
      expect(lineCount(a)).toBe(2);
    }
  });
});

describe('the currency on the ground', () => {
  it('drops as gold coins: a round coin, gold, not a pale diamond', () => {
    const field = new LootField(new Scene(), () => 0);
    field.spawn([{ kind: 'shards', amount: 12 }], new Vector3());
    expect(field.pickups.length).toBeGreaterThan(0);
    for (const p of field.pickups) {
      const meshes: Mesh[] = [];
      p.object.traverse((o) => { if ((o as Mesh).isMesh) meshes.push(o as Mesh); });
      const coin = meshes.find((m) => m.geometry instanceof CylinderGeometry);
      expect(coin, 'a coin mesh').toBeTruthy();
      const c = (coin!.material as MeshStandardMaterial).color;
      expect(c.r).toBeGreaterThan(c.b * 2); // gold, not white-blue
    }
  });
});

describe('taking an item', () => {
  it('reports the item\'s own rarity when it reaches the hero (the chime and sparkle match the drop)', () => {
    const field = new LootField(new Scene(), () => 0);
    field.spawn([{ kind: 'item', itemId: 'yeti-pelt', count: 1 }], new Vector3());
    const got: number[] = [];
    field.onAbsorbed = (r) => got.push(r);
    field.take(field.pickups[0]);
    for (let i = 0; i < 20; i++) field.update(0.05, new Vector3(5, 0, 0));
    expect(got).toEqual([ITEMS['yeti-pelt'].rarity]);
  });
});

// The full pass of 2026-11-15 ("addictive and dopamine based"): an item that has landed is yours when you walk onto it
// (no F per bone); F still takes one from further off.
describe('walking onto an item', () => {
  it('hands over a landed item within reach, once, and nothing still in the air or out of reach', () => {
    const field = new LootField(new Scene(), () => 0);
    field.spawn([{ kind: 'item', itemId: 'yeti-pelt', count: 1 }], new Vector3());
    const p = field.pickups[0];
    expect(field.touching(new Vector3(0, 0, 0))).toEqual([]);
    for (let i = 0; i < 60 && !p.landed; i++) field.update(0.05, new Vector3(50, 0, 0));
    expect(p.landed).toBe(true);
    expect(field.touching(new Vector3(p.pos.x + 3, 0, p.pos.z))).toEqual([]);
    expect(field.touching(new Vector3(p.pos.x + 1, 0, p.pos.z))).toEqual([p]);
  });

  it('never hands over coins (they fly in on their own)', () => {
    const field = new LootField(new Scene(), () => 0);
    field.spawn([{ kind: 'shards', amount: 12 }], new Vector3());
    for (let i = 0; i < 60; i++) field.update(0.05, new Vector3(50, 0, 0));
    expect(field.touching(new Vector3(0, 0, 0))).toEqual([]);
  });
});

// The playtest of 2026-11-14: loot "must look unique, not just some white cube or circle". An item on the ground is
// dressed as its own thing (ItemLooks: a model or a drawn icon) in a glow of its own colour.
describe('an item on the ground', () => {
  it('is dressed as its own look, not a crystal or a plank', () => {
    const dressed: string[] = [];
    const field = new LootField(new Scene(), () => 0, (_o, id) => { dressed.push(id); });
    field.spawn([{ kind: 'item', itemId: 'moon-dew', count: 1 }, { kind: 'item', itemId: 'travelers-blade', count: 1 }], new Vector3());
    expect(dressed).toEqual(['moon-dew', 'travelers-blade']);
    for (const p of field.pickups) p.object.traverse((o) => {
      const g = (o as Mesh).geometry;
      expect(g instanceof OctahedronGeometry || g instanceof BoxGeometry).toBe(false);
    });
  });

  it('glows its own colour, never the near-white of a common item', () => {
    for (const id of ['moon-dew', 'beast-fang', 'travelers-blade', 'old-bone']) {
      const field = new LootField(new Scene(), () => 0);
      field.spawn([{ kind: 'item', itemId: id, count: 1 }], new Vector3());
      const glows: number[] = [];
      field.pickups[0].object.traverse((o) => { if (o.userData.glow !== undefined) glows.push(o.userData.glow); });
      expect(glows, id).toContain(itemGlow(id));
    }
  });
});

describe('one shared pile in co-op (the playtest of 2026-11-21: a friend took the boss loot, it still lay on my screen)', () => {
  const land = (f: LootField, at = new Vector3(50, 0, 0)) => { for (let i = 0; i < 60; i++) f.update(0.05, at); };

  it('the host\'s pile lands the same on every screen: each pickup with its id, where it starts and how it is thrown', () => {
    const host = new LootField(new Scene(), () => 0);
    const sent = host.spawn([{ kind: 'shards', amount: 12 }, { kind: 'item', itemId: 'yeti-pelt', count: 1 }], new Vector3(3, 1, 4), true);
    expect(sent.length).toBe(host.pickups.length);
    expect(new Set(sent.map((s) => s.id)).size).toBe(sent.length);
    const guest = new LootField(new Scene(), () => 0);
    guest.spawnShared(sent);
    land(host); land(guest);
    for (const s of sent) {
      const a = host.byId(s.id)!, b = guest.byId(s.id)!;
      expect(b.drop).toEqual(a.drop);
      expect(b.pos.distanceTo(a.pos)).toBeLessThan(1e-6);
    }
  });

  it('a guest asks the host before taking: the pickup waits (no second grab), and is theirs only when the host says so', () => {
    const guest = new LootField(new Scene(), () => 0);
    const asked: number[] = [];
    guest.ask = (id) => { asked.push(id); return false; };
    const sent = new LootField(new Scene(), () => 0).spawn([{ kind: 'item', itemId: 'yeti-pelt', count: 1 }], new Vector3(), true);
    guest.spawnShared(sent);
    land(guest);
    const p = guest.pickups[0];
    expect(guest.claim(p)).toBe(false);
    expect(asked).toEqual([sent[0].id]);
    expect(guest.touching(p.pos)).toEqual([]);
    expect(guest.nearest(p.pos, 3)).toBeNull();
    const got: string[] = [];
    guest.onGranted = (q) => { if (q.drop.kind === 'item') got.push(q.drop.itemId); };
    guest.taken(sent[0].id, true);
    expect(got).toEqual(['yeti-pelt']);
    expect(guest.pickups).toEqual([]);
  });

  it('what a friend took goes from this screen; a host decides its own grabs at once', () => {
    const f = new LootField(new Scene(), () => 0);
    const sent = f.spawn([{ kind: 'item', itemId: 'yeti-pelt', count: 1 }, { kind: 'item', itemId: 'moon-dew', count: 2 }], new Vector3(), true);
    const granted: number[] = [];
    f.onGranted = () => granted.push(1);
    f.taken(sent[0].id, false);
    expect(f.pickups.map((p) => p.drop.kind === 'item' && p.drop.itemId)).toEqual(['moon-dew']);
    expect(granted).toEqual([]);
    f.ask = () => true;
    expect(f.claim(f.pickups[0])).toBe(true);
  });

  it('a coin reached on a guest waits for the host too; the gold comes when the host gives it', () => {
    const guest = new LootField(new Scene(), () => 0);
    guest.ask = () => false;
    guest.spawnShared(new LootField(new Scene(), () => 0).spawn([{ kind: 'shards', amount: 5 }], new Vector3(), true));
    let gold = 0;
    for (let i = 0; i < 80; i++) gold += guest.update(0.05, new Vector3(0, 0, 0));
    expect(gold).toBe(0);
    const ids = guest.pickups.map((p) => p.id);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) guest.taken(id, true);
    gold += guest.update(0.05, new Vector3(0, 0, 0));
    expect(gold).toBe(5);
  });

  it('a pickup nobody answered for (the host gone) can be taken again after a moment', () => {
    const guest = new LootField(new Scene(), () => 0);
    guest.ask = () => false;
    guest.spawnShared(new LootField(new Scene(), () => 0).spawn([{ kind: 'item', itemId: 'yeti-pelt', count: 1 }], new Vector3(), true));
    land(guest);
    const p = guest.pickups[0];
    guest.claim(p);
    for (let i = 0; i < 80; i++) guest.update(0.05, new Vector3(50, 0, 0));
    expect(guest.touching(p.pos)).toEqual([p]);
  });
});

describe('validDrop: a drop off the wire', () => {
  it('keeps real items and coin amounts, refuses the rest', () => {
    expect(validDrop({ kind: 'item', itemId: 'yeti-pelt', count: 2 })).toEqual({ kind: 'item', itemId: 'yeti-pelt', count: 2 });
    expect(validDrop({ kind: 'shards', amount: 7 })).toEqual({ kind: 'shards', amount: 7 });
    expect(validDrop({ kind: 'item', itemId: 'no-such-thing', count: 1 })).toBeNull();
    expect(validDrop({ kind: 'item', itemId: 'yeti-pelt', count: 1e9 })).toBeNull();
    expect(validDrop({ kind: 'shards', amount: -3 })).toBeNull();
    expect(validDrop({ kind: 'item', itemId: 'constructor', count: 1 })).toBeNull();
    expect(validDrop(null)).toBeNull();
  });
});

describe('a story item left on the ground (v15: a memory shard)', () => {
  it('waits there for good; an ordinary item is gone after five minutes', () => {
    const field = new LootField(new Scene(), () => 0);
    field.spawn([{ kind: 'item', itemId: 'memory-crown', count: 1 }, { kind: 'item', itemId: 'yeti-pelt', count: 1 }], new Vector3());
    const far = new Vector3(500, 0, 500);
    for (let i = 0; i < 320; i++) field.update(1, far);
    const ids = field.pickups.map((p) => (p.drop.kind === 'item' ? p.drop.itemId : ''));
    expect(ids).toContain('memory-crown');
    expect(ids).not.toContain('yeti-pelt');
  });
});

// The review of 2026-12-28: The Crown rides on the crown itself now (no shard). The crown is headgear, not a key: left
// lying five minutes, or thrown past the hall's floor, it was gone, its keeper beaten for good, the memory with it.
describe('an item that carries a memory (the crown: The Crown)', () => {
  it('waits on the ground for good, as a shard does', () => {
    const field = new LootField(new Scene(), () => 0);
    field.spawn([{ kind: 'item', itemId: 'bonesworth-crown', count: 1 }, { kind: 'item', itemId: 'yeti-pelt', count: 1 }], new Vector3());
    const far = new Vector3(500, 0, 500);
    for (let i = 0; i < 320; i++) field.update(1, far);
    const ids = field.pickups.map((p) => (p.drop.kind === 'item' ? p.drop.itemId : ''));
    expect(ids).toContain('bonesworth-crown');
    expect(ids).not.toContain('yeti-pelt');
  });

  it('comes back to where it was dropped when it falls out of the world', () => {
    const field = new LootField(new Scene(), () => 0);
    field.spawn([{ kind: 'item', itemId: 'bonesworth-crown', count: 1 }], new Vector3(3, 5, 4));
    const p = field.pickups[0];
    p.pos.y = -250; p.landed = false;
    field.update(0.05, new Vector3(500, 0, 500));
    expect(field.pickups).toHaveLength(1);
    expect(p.pos.y).toBeGreaterThan(-100);
    expect(Math.hypot(p.pos.x - 3, p.pos.z - 4)).toBeLessThan(3);
  });
});

describe('a story item that falls out of the world (v15)', () => {
  it('comes back to where it was dropped, not gone for good', () => {
    const field = new LootField(new Scene(), () => 0);
    field.spawn([{ kind: 'item', itemId: 'memory-crown', count: 1 }], new Vector3(3, 5, 4));
    const p = field.pickups[0];
    p.pos.y = -250; p.landed = false;
    field.update(0.05, new Vector3(500, 0, 500));
    expect(field.pickups).toHaveLength(1);
    expect(p.pos.y).toBeGreaterThan(-100);
    expect(Math.hypot(p.pos.x - 3, p.pos.z - 4)).toBeLessThan(3);
  });
});
