/**
 * The save file: one JSON document under one storage key, written when something changed and a minute has passed
 * (`tick`), or at once (`write`) at the moments that matter. Pure: no three.js, no DOM; the storage is handed in
 * (localStorage in the game, a Map in the tests).
 */
import type { Zone } from './Events';
import type { InvSnapshot } from '../items/Inventory';
import { AFFIX_TOKENS, ITEMS, itemDef, type Affix } from '../items/Items';

export interface SaveV1 {
  v: 1;
  /** When it was written (ms since the epoch). */
  t: number;
  zone: Zone;
  pos: { x: number; y: number; z: number };
  yaw: number;
  /** The active hero. */
  hero: string;
  /** Each hero's HP by id. */
  hp: Record<string, number>;
  inventory: InvSnapshot;
  /** Quest id → stage (Quests.snapshot). */
  quests: Record<string, string>;
  /** Enemy kinds killed so far (Quests.slain): a quest given after its kill still counts it (Quests.restoreSlain). */
  slain: string[];
  /** Feats and flags set so far (WorldState). */
  flags: string[];
  /** WorldState snapshot, once it exists. */
  state?: unknown;
  progress: { xp: number; level: number };
  /** Bosses slain, by kind, with the time (ms) they fell: their respawn clocks pick up from there. */
  bosses: Record<string, { slainAt: number }>;
  /** Chest ids opened (data/chests). */
  chests: string[];
  /** Companion NPC ids hired. */
  companions: string[];
  newGamePlus: boolean;
  /** Silly titles earned (game/Hype.ts Titles); missing in older saves. */
  titles?: string[];
  /** Progress toward the titles not earned yet (counts by id); missing in older saves. */
  titleProgress?: Record<string, number>;
  /** The memories won back (v15, "Who We Were", game/Memories.ts); missing in older saves. */
  memories?: string[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * The browser's storage, or one in memory when reaching it throws (an itch.io iframe with third-party cookies blocked,
 * some private windows): the game still runs, it just forgets on reload.
 */
export function storageOr(get: () => StorageLike): StorageLike {
  try { return get(); } catch {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
  }
}

export const SAVE_KEY = 'ginseng.save.v1';
/** Seconds between autosaves. */
export const SAVE_INTERVAL = 60;

const ZONES: Record<Zone, true> = { island: true, galaxy: true, sunken: true, treehouse: true, dream: true, graveyard: true, vale: true, 'tavern-room': true, 'crypt-room': true, 'castle-hall': true, 'lune-castle': true, pit: true, halls: true, ascii: true, starsea: true, goblins: true, bones: true };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);
const isRecordOf = <T>(v: unknown, ok: (x: unknown) => x is T): v is Record<string, T> => isObj(v) && Object.values(v).every(ok);

/** The seven elements an affix may name (items/Items AFFIX_TOKENS); a Set, so 'constructor' and its kin are not in it. */
const ELEMENTS = new Set<string>(Object.keys(AFFIX_TOKENS));
const isOptNum = (v: unknown): v is number | undefined => v === undefined || isNum(v);

/**
 * An affix with a string name and, where present, finite numbers for atk/hp/crit and a real element: a line like
 * atk '9' would otherwise ride through Inventory.atkBonus into computeDamage as the string "409".
 */
function isAffix(v: unknown): v is Affix {
  return isObj(v) && isStr(v.name) && isOptNum(v.atk) && isOptNum(v.hp) && isOptNum(v.crit)
    && (v.element === undefined || (isStr(v.element) && ELEMENTS.has(v.element)));
}

/**
 * An item id: a key ITEMS owns, or one it has not at all (an item since removed: Inventory.restore drops that entry
 * and keeps the bag); never a key every object inherits ('constructor', '__proto__', 'toString'), which ITEMS[id]
 * answers with something truthy that is no item.
 */
const isItemId = (v: unknown): v is string => isStr(v) && (itemDef(v) !== undefined || !(v in ITEMS));

function isInventory(v: unknown): v is InvSnapshot {
  if (!isObj(v) || !isNum(v.shards) || !Array.isArray(v.entries)) return false;
  return v.entries.every((e) => isObj(e) && isItemId(e.itemId) && isNum(e.count)
    && (e.equippedBy === undefined || isStr(e.equippedBy)) && (e.charmOf === undefined || isStr(e.charmOf))
    && (e.affix === undefined || isAffix(e.affix)));
}

/** A version-1 document with every required field of the right shape, or null. */
function validateV1(raw: Record<string, unknown>): SaveV1 | null {
  const ok = raw.v === 1 && isNum(raw.t)
    && isStr(raw.zone) && ZONES[raw.zone as Zone] === true
    && isObj(raw.pos) && isNum(raw.pos.x) && isNum(raw.pos.y) && isNum(raw.pos.z)
    && isNum(raw.yaw) && isStr(raw.hero)
    && isRecordOf(raw.hp, isNum)
    && isInventory(raw.inventory)
    && isRecordOf(raw.quests, isStr) && isStrList(raw.slain)
    && isStrList(raw.flags)
    && isObj(raw.progress) && isNum(raw.progress.xp) && isNum(raw.progress.level)
    && isRecordOf(raw.bosses, (b): b is { slainAt: number } => isObj(b) && isNum(b.slainAt))
    && isStrList(raw.chests) && isStrList(raw.companions)
    && typeof raw.newGamePlus === 'boolean'
    && (raw.memories === undefined || isStrList(raw.memories));
  return ok ? (raw as unknown as SaveV1) : null;
}

/** Brings a parsed document of any version up to the current one; null when it is not a save we can use. */
export function migrate(raw: unknown): SaveV1 | null {
  if (!isObj(raw)) return null;
  switch (raw.v) {
    case 1: return validateV1(raw);
    // Later versions convert here, oldest first, then fall into validateV1.
    default: return null;
  }
}

export class Save {
  private dirty = false;
  private clock = 0;
  private lastWrite = 0;

  constructor(private readonly storage: StorageLike, readonly key = SAVE_KEY) {}

  /** True when a usable save is stored (the title shows CONTINUE). */
  has(): boolean {
    return this.load() !== null;
  }

  /** The stored save, or null when there is none or it is malformed (never throws). */
  load(): SaveV1 | null {
    try {
      const text = this.storage.getItem(this.key);
      if (text === null) return null;
      return migrate(JSON.parse(text));
    } catch {
      return null;
    }
  }

  /**
   * Writes now (zone changes, quest steps, boss kills, chests) and resets the autosave clock. False when the storage
   * refused (full or denied): the save stays dirty, and the next tick past the interval tries again.
   */
  write(s: SaveV1): boolean {
    if (this.wiped || this.held()) return false;
    // (A hero whose health went NaN comes back alive at 1, not the whole save lost over it.)
    const hp = Object.fromEntries(Object.entries(s.hp).map(([k, v]) => [k, Number.isFinite(v) ? v : 1]));
    const text = JSON.stringify({ ...s, hp });
    // Never a save that would not load (a NaN anywhere else turns to null in JSON): the last good one stays.
    let valid = false;
    try { valid = migrate(JSON.parse(text)) !== null; } catch { valid = false; }
    if (!valid) { this.dirty = true; this.lastWrite = this.clock; return false; }
    let ok = true;
    try { this.storage.setItem(this.key, text); } catch { ok = false; }
    this.dirty = !ok;
    this.lastWrite = this.clock;
    return ok;
  }

  clear(): void {
    try { this.storage.removeItem(this.key); } catch { /* nothing to clear */ }
    this.dirty = false;
  }

  /** While this says so nothing is written (main.ts: after an error the world may be half-updated; review N5). */
  private held: () => boolean = () => false;

  /** Every write, the immediate ones and the autosave's, is refused while `hold()` is true. */
  holdWhile(hold: () => boolean): void {
    this.held = hold;
  }

  /** Set by `wipe`: this run's state may never be written again. */
  private wiped = false;

  /** A new game: the save goes, and nothing the old run still holds is written after (the page then reloads). */
  wipe(): void {
    this.clear();
    this.wiped = true;
  }

  /** Something worth keeping changed: the next tick past the interval writes. */
  markDirty(): void {
    this.dirty = true;
  }

  /**
   * Advances the autosave clock; writes `snapshot()` when dirty and SAVE_INTERVAL seconds have passed since the last
   * write (or attempt). Returns whether it wrote. A NaN, infinite or negative dt counts for nothing (a NaN clock
   * would otherwise write on every dirty tick for good).
   */
  tick(dt: number, snapshot: () => SaveV1): boolean {
    this.clock += Number.isFinite(dt) ? Math.max(0, dt) : 0;
    if (!this.dirty || this.clock - this.lastWrite < SAVE_INTERVAL) return false;
    return this.write(snapshot());
  }
}
