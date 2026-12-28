import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Scene, type Sprite, Vector3 } from 'three';
import { AFFIX_TOKENS, ITEMS, rollAffix, type Affix } from '../items/Items';
import { itemGlow } from '../items/ItemLooks';
import { PALETTE } from '../render/palette';
import { glowSprite } from '../render/Glow';
import { disposeObject } from '../render/dispose';
import type { DropEntry } from '../data/enemies';
import { MEMORY_CARRIERS } from '../data/memories';

/** One coin's geometry and gold, shared by every coin on the ground (disposeObject skips them: `userData.shared`). */
const COIN_R = 0.13;
const coinGeometry = new CylinderGeometry(COIN_R, COIN_R, 0.028, 24, 1).rotateX(Math.PI / 2);
const coinFace = new CylinderGeometry(COIN_R * 0.72, COIN_R * 0.72, 0.034, 24, 1).rotateX(Math.PI / 2);
const coinGold = new MeshStandardMaterial({ color: 0xffb627, metalness: 0.85, roughness: 0.32, emissive: 0x7a4a00, emissiveIntensity: 0.55 });
const coinStamp = new MeshStandardMaterial({ color: 0xffd25e, metalness: 0.9, roughness: 0.22, emissive: 0x8a5a08, emissiveIntensity: 0.6 });

/** A gold coin standing on its rim (faces along z), with a raised stamped face. */
function goldCoin(): Group {
  const g = new Group();
  const rim = new Mesh(coinGeometry, coinGold);
  const face = new Mesh(coinFace, coinStamp);
  rim.userData.shared = face.userData.shared = true;
  g.add(rim, face);
  return g;
}

/** An item on the ground; a dropped weapon carries the affix it rolled (the pickup hands it to `inventory.add`). */
export type ItemDrop = { kind: 'item'; itemId: string; count: number; affix?: Affix };
export type Drop = ItemDrop | { kind: 'shards'; amount: number };

/** Rolls a drop table; weapons roll an affix by their rarity. Pure and seedable through `rnd`. */
export function rollDrops(table: DropEntry[] | undefined, shards: [number, number], rnd: () => number = Math.random): Drop[] {
  const out: Drop[] = [];
  const amount = Math.round(shards[0] + rnd() * (shards[1] - shards[0]));
  if (amount > 0) out.push({ kind: 'shards', amount });
  for (const d of table ?? []) {
    if (!(rnd() < d.chance)) continue;
    const drop: ItemDrop = { kind: 'item', itemId: d.itemId, count: 1 };
    const def = ITEMS[d.itemId];
    const affix = def?.kind === 'weapon' ? rollAffix(def.rarity, rnd) : null;
    if (affix) drop.affix = affix;
    out.push(drop);
  }
  return out;
}

/** A drop that came over the wire (a co-op host's pile), or null: a real item in a sane count, or a coin amount. */
export function validDrop(d: unknown): Drop | null {
  if (!d || typeof d !== 'object') return null;
  const o = d as Record<string, unknown>;
  const whole = (n: unknown, max: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= max;
  if (o.kind === 'shards') return whole(o.amount, 100_000) ? { kind: 'shards', amount: o.amount } : null;
  if (o.kind !== 'item' || typeof o.itemId !== 'string' || !Object.prototype.hasOwnProperty.call(ITEMS, o.itemId) || !whole(o.count, 999)) return null;
  const out: ItemDrop = { kind: 'item', itemId: o.itemId, count: o.count };
  const a = o.affix as Record<string, unknown> | undefined;
  if (a && typeof a === 'object' && typeof a.name === 'string' && a.name.length <= 40) {
    const num = (k: string) => (typeof a[k] === 'number' && Number.isFinite(a[k]) ? (a[k] as number) : undefined);
    out.affix = { name: a.name, atk: num('atk'), hp: num('hp'), crit: num('crit'), element: typeof a.element === 'string' && Object.prototype.hasOwnProperty.call(AFFIX_TOKENS, a.element) ? (a.element as Affix['element']) : undefined };
    for (const k of ['atk', 'hp', 'crit', 'element'] as const) if (out.affix[k] === undefined) delete out.affix[k];
  }
  return out;
}

export interface Pickup {
  drop: Drop; object: Group; pos: Vector3; vel: Vector3; life: number; spin: number; landed: boolean;
  /** Co-op: the host's id for it, the same on every screen (-1: this screen's own pickup). */
  id: number;
  /** Where it was dropped: a story item that falls out of the world comes back here. */
  home?: Vector3;
  /** Seconds left waiting for the host's answer to a grab (0: not asked); hidden and untouchable meanwhile. */
  pending: number;
}

/** A pickup of a shared pile as the host sends it (co-op): its id, its drop, where it starts and how it is thrown. */
export interface SharedPickup { id: number; drop: Drop; at: [number, number, number]; vel: [number, number, number] }

/** How long a grab waits for the host's answer before the pickup can be taken again (the host gone, a lost message). */
const ASK_WAIT = 2.5;
/** The next shared pickup's id (a random start: a friend who takes over the room keeps clear of the old host's ids). */
let nextShared = 1 + Math.floor(Math.random() * 1e6) * 1024;

/** A taken item on its way into the hero: lifts, spirals in, shrinks to a spark. */
interface Absorbing { object: Group; from: Vector3; t: number; turn: number; rarity: number; color: number }

/** A little starburst where something was absorbed. */
interface Sparkle { sprites: Sprite[]; t: number; at: Vector3 }

/** World pickups: gold coins that fly to the player, item crystals that are taken with F. */
export class LootField {
  readonly pickups: Pickup[] = [];
  private readonly tmp = new Vector3();
  private readonly chest = new Vector3();
  private readonly absorbing: Absorbing[] = [];
  private readonly sparkles: Sparkle[] = [];
  /** Called when a taken item reaches the hero (its rarity, 0 for shards): the whoosh and chime. */
  onAbsorbed: ((rarity: number) => void) | null = null;
  /**
   * Co-op (the playtest of 2026-11-21: one shared pile, first to grab it keeps it): a grab of a shared pickup asks this,
   * which tells the host (or, on the host, everyone) and says whether it is this player's now (true on the host). A
   * guest's grab waits for the host's answer (`taken`).
   */
  ask: ((id: number) => boolean) | null = null;
  /** The host gave this player an item they asked for: take it (`take`) into the bag. */
  onGranted: ((p: Pickup) => void) | null = null;
  /** Gold the host gave this player since the last step (coins they reached). */
  private owed = 0;

  /**
   * `dress` puts an item's own look into its pickup (ItemLooks: a small model or a drawn icon; combat/LootLooks), the
   * group's origin at the middle of the thing; without it an item shows only its glow.
   */
  constructor(
    private readonly scene: Scene,
    private readonly heightAt: (x: number, z: number, y?: number) => number,
    private readonly dress: ((object: Group, itemId: string) => void) | null = null,
  ) {}

  /** Throws `drops` out at `at`; `shared` (a co-op host's pile): each gets an id, and what to send is returned. */
  spawn(drops: Drop[], at: Vector3, shared = false): SharedPickup[] {
    const out: SharedPickup[] = [];
    const put = (drop: Drop): void => {
      const p = this.place(drop, at, shared ? nextShared++ : -1);
      if (shared) out.push({ id: p.id, drop, at: [at.x, at.y, at.z], vel: [p.vel.x, p.vel.y, p.vel.z] });
    };
    for (const drop of drops) {
      if (drop.kind === 'shards') {
        const motes = Math.min(8, Math.max(2, Math.round(drop.amount / 6)));
        for (let i = 0; i < motes; i++) put({ kind: 'shards', amount: i === 0 ? drop.amount - Math.floor(drop.amount / motes) * (motes - 1) : Math.floor(drop.amount / motes) });
      } else put(drop);
    }
    return out;
  }

  /** The host's pile (co-op), thrown here as it was there: the same pickups, landing in the same places. */
  spawnShared(list: SharedPickup[]): void {
    for (const s of list) if (!this.byId(s.id)) this.place(s.drop, new Vector3(...s.at), s.id, new Vector3(...s.vel));
  }

  byId(id: number): Pickup | undefined {
    return this.pickups.find((p) => p.id === id);
  }

  /** Whether this player may take `p` now: their own pickup, or the host's say; a guest's grab waits for the host. */
  claim(p: Pickup): boolean {
    if (p.pending > 0) return false;
    if (p.id < 0 || !this.ask || this.ask(p.id)) return true;
    p.pending = ASK_WAIT;
    p.object.visible = false;
    return false;
  }

  /** The host's word on a shared pickup: this player's (`mine`: into the bag, the gold to the purse) or a friend's (gone). */
  taken(id: number, mine: boolean): void {
    const p = this.byId(id);
    if (!p) return;
    p.pending = 0;
    p.object.visible = true;
    if (mine && p.drop.kind === 'item') {
      this.onGranted?.(p);
      if (this.pickups.includes(p)) this.take(p);
      return;
    }
    if (mine && p.drop.kind === 'shards') this.owed += p.drop.amount;
    this.pickups.splice(this.pickups.indexOf(p), 1);
    this.scene.remove(p.object);
    disposeObject(p.object, true);
    this.sparkle(p.pos, p.drop.kind === 'item' ? itemGlow(p.drop.itemId) : 0xffc23a);
  }

  private place(drop: Drop, at: Vector3, id = -1, thrown?: Vector3): Pickup {
    const object = new Group();
    let spin = 1.5;
    if (drop.kind === 'shards') {
      // A gold coin standing on its rim and spinning (the currency: the kingdom's coin heaps, coin-block/coin-table):
      // a stamped face on each side, a milled rim, a warm glint for the bloom.
      object.add(goldCoin());
      object.add(glowSprite(0xffc23a, 0.55, 0.5, true));
      spin = 4;
    } else {
      // The thing itself (a bottle, the crown, a sword, a fang...), turning slowly in a soft glow of its own colour
      // (a crystal or a plank in the rarity's colour read as the white cube and circle the playtest named; no beam).
      const def = ITEMS[drop.itemId];
      const glow = glowSprite(itemGlow(drop.itemId), 0.9 + def.rarity * 0.15, 0.4, true);
      glow.position.y = 0.5;
      object.add(glow);
      this.dress?.(object, drop.itemId);
      spin = 1.1;
    }
    object.position.copy(at);
    this.scene.add(object);
    const a = Math.random() * Math.PI * 2;
    const p: Pickup = {
      drop, object, pos: at.clone(), vel: thrown ?? new Vector3(Math.cos(a) * 3, 6 + Math.random() * 3, Math.sin(a) * 3),
      life: 0, spin, landed: false, id, pending: 0, home: at.clone(),
    };
    this.pickups.push(p);
    return p;
  }

  /** Nearest item pickup within `range` of the player, for the F prompt. */
  nearest(player: Vector3, range: number): Pickup | null {
    let best: Pickup | null = null;
    let bd = range;
    for (const p of this.pickups) {
      if (p.drop.kind !== 'item' || p.pending > 0) continue;
      const d = this.tmp.copy(p.pos).sub(player).length();
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  /** Landed item pickups the player stands on (within `reach` across, 2 m up or down): walked onto, they are taken. */
  touching(player: Vector3, reach = 1.6): Pickup[] {
    const out: Pickup[] = [];
    for (const p of this.pickups) {
      if (p.drop.kind !== 'item' || !p.landed || p.pending > 0) continue;
      if (Math.hypot(p.pos.x - player.x, p.pos.z - player.z) < reach && Math.abs(p.pos.y - player.y) < 2) out.push(p);
    }
    return out;
  }

  /** Takes an item pickup: it is yours at once, and flies into you over the next half second. */
  take(p: Pickup): Drop {
    const i = this.pickups.indexOf(p);
    if (i < 0) return p.drop;
    this.pickups.splice(i, 1);
    const rarity = p.drop.kind === 'item' ? ITEMS[p.drop.itemId].rarity : 0;
    const color = p.drop.kind === 'item' ? itemGlow(p.drop.itemId) : PALETTE.rune;
    this.absorbing.push({ object: p.object, from: p.object.position.clone(), t: 0, turn: Math.random() < 0.5 ? 1 : -1, rarity, color });
    return p.drop;
  }

  private sparkle(at: Vector3, color: number): void {
    const sprites: Sprite[] = [];
    for (let i = 0; i < 6; i++) { const s = glowSprite(i % 2 ? color : PALETTE.moon, 0.3, 0.9, true); s.position.copy(at); this.scene.add(s); sprites.push(s); }
    this.sparkles.push({ sprites, t: 0, at: at.clone() });
  }

  /** Physics + coin magnet. Returns the coins collected this step. */
  update(dt: number, player: Vector3): number {
    let collected = this.owed;
    this.owed = 0;
    // Taken items: up off the ground, then a tightening spiral into the hero's chest, shrinking to a spark.
    const chest = this.chest.set(player.x, player.y + 1.15, player.z);
    for (let i = this.absorbing.length - 1; i >= 0; i--) {
      const a = this.absorbing[i];
      a.t += dt / 0.6;
      const k = Math.min(1, a.t);
      const ease = k * k * (3 - 2 * k);
      const lift = Math.sin(Math.min(1, k * 2) * Math.PI) * 0.7;
      const r = (1 - ease) * 0.9;
      const ang = k * Math.PI * 3 * a.turn;
      a.object.position.set(
        a.from.x + (chest.x - a.from.x) * ease + Math.cos(ang) * r,
        a.from.y + (chest.y - a.from.y) * ease + lift,
        a.from.z + (chest.z - a.from.z) * ease + Math.sin(ang) * r,
      );
      a.object.rotation.y += dt * 14;
      a.object.scale.setScalar(Math.max(0.05, 1 - ease * 0.95));
      if (k >= 1) {
        this.scene.remove(a.object);
        disposeObject(a.object, true);
        this.absorbing.splice(i, 1);
        this.sparkle(chest, a.color);
        this.onAbsorbed?.(a.rarity);
      }
    }
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.t += dt / 0.4;
      s.sprites.forEach((sp, j) => {
        const a = (j / s.sprites.length) * Math.PI * 2;
        sp.position.set(s.at.x + Math.cos(a) * s.t * 0.7, s.at.y + Math.sin(a * 2) * s.t * 0.3, s.at.z + Math.sin(a) * s.t * 0.7);
        sp.material.opacity = 0.9 * (1 - s.t);
        sp.scale.setScalar(0.3 * (1 - s.t * 0.6));
      });
      if (s.t >= 1) { for (const sp of s.sprites) { this.scene.remove(sp); sp.material.dispose(); } this.sparkles.splice(i, 1); }
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life += dt;
      // (A grab nobody answered: back for the taking.)
      if (p.pending > 0) {
        p.pending = Math.max(0, p.pending - dt);
        if (p.pending > 0) continue;
        p.object.visible = true;
      }
      // Left lying for long, or fallen off the world: gone.
      // (A story item, a key such as a memory shard, waits on the ground for good. So does the thing a memory comes
      // back with itself: the crown, which is headgear. Gone, its memory was gone with it, its keeper beaten for good.)
      const keep = p.drop.kind === 'item' && (ITEMS[p.drop.itemId]?.kind === 'key' || MEMORY_CARRIERS.has(p.drop.itemId));
      if (keep && p.pos.y < -100 && p.home) { p.pos.copy(p.home); p.vel.set(0, 0, 0); p.landed = false; }
      if ((!keep && p.life > (p.drop.kind === 'shards' ? 120 : 300)) || p.pos.y < -100) { this.scene.remove(p.object); disposeObject(p.object, true); this.pickups.splice(i, 1); continue; }
      if (!p.landed) {
        p.vel.y -= 18 * dt;
        p.pos.addScaledVector(p.vel, dt);
        const g = this.heightAt(p.pos.x, p.pos.z, p.pos.y) + 0.15;
        if (p.pos.y <= g && p.vel.y < 0) { p.pos.y = g; p.landed = true; }
      } else if (p.drop.kind === 'shards' && p.life > 0.6) {
        const d = this.tmp.copy(player).sub(p.pos);
        d.y += 1;
        const dist = d.length();
        if (dist < 4.5) {
          p.pos.addScaledVector(d.normalize(), (14 + (4.5 - dist) * 8) * dt);
          if (dist < 0.6 && !this.claim(p)) continue;
          if (dist < 0.6) { collected += p.drop.amount; this.scene.remove(p.object); disposeObject(p.object, true); this.pickups.splice(i, 1); this.sparkle(p.pos, 0xffc23a); continue; }
        }
      }
      p.object.position.copy(p.pos);
      p.object.rotation.y += dt * p.spin;
      if (p.landed) p.object.position.y += Math.sin(p.life * 3) * 0.08 + 0.1;
    }
    return collected;
  }
}

/** How many copies of `itemId` this player has asked the host for and not yet heard back on (one-each items). */
export function askingFor(pickups: ReadonlyArray<Pick<Pickup, 'pending' | 'drop'>>, itemId: string): number {
  return pickups.filter((p) => p.pending > 0 && p.drop.kind === 'item' && p.drop.itemId === itemId).length;
}
