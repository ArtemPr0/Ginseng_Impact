import { MEMORIES, memoryForBoss, shardItem, type Memory, type MemoryId } from '../data/memories';
import type { ItemDrop } from '../combat/Loot';

/**
 * The memories the squad has won back (v15, "Who We Were"): one set for everyone in a session (the host relays each
 * pickup as `memory {id}`; joining merges both sides'), saved in every player's save. Pure.
 */
export class Memories {
  private readonly have = new Set<MemoryId>();

  /** True when it is new (then the caller plays the flashback and tells the others). */
  unlock(id: MemoryId): boolean {
    if (this.have.has(id) || !MEMORIES.some((m) => m.id === id)) return false;
    this.have.add(id);
    return true;
  }

  has(id: MemoryId): boolean {
    return this.have.has(id);
  }

  get count(): number {
    return this.have.size;
  }

  get complete(): boolean {
    return this.have.size === MEMORIES.length;
  }

  /** In the stage order (Aldric's three, Wren's, Orlan's). */
  toSave(): MemoryId[] {
    return MEMORIES.filter((m) => this.have.has(m.id)).map((m) => m.id);
  }

  load(list: unknown): void {
    this.have.clear();
    if (Array.isArray(list)) for (const id of list) if (typeof id === 'string') this.unlock(id as MemoryId);
  }

  /** A friend's memories joined to ours: the ones that are new here. */
  merge(list: readonly string[]): MemoryId[] {
    return list.filter((id) => this.unlock(id as MemoryId)) as MemoryId[];
  }

  /**
   * What a slain `kind` leaves for the memory it held: its shard, unless the memory is back already or its shard still
   * lies on the ground (`lying`: the item ids there), so a boss killed again never doubles it. Nothing for a memory
   * that rides on the boss's own prize (`carrier`: The Crown comes back with the crown).
   */
  shardDrop(kind: string, lying: readonly string[]): ItemDrop | null {
    const m = memoryForBoss(kind);
    if (!m || m.carrier || this.have.has(m.id) || lying.includes(shardItem(m.id))) return null;
    return { kind: 'item', itemId: shardItem(m.id), count: 1 };
  }

  /** Memories whose boss is already dead (an old save) but which are not back: their shards wait at the boss's lair. */
  owed(slain: ReadonlySet<string>): Memory[] {
    return MEMORIES.filter((m) => !m.carrier && slain.has(m.boss) && !this.have.has(m.id));
  }

  /**
   * Memories that ride on an item this player already has (`owns`) but which are not back: a save from before the
   * crown carried The Crown, where the crown was taken and its shard left lying.
   */
  carried(owns: (itemId: string) => boolean): Memory[] {
    return MEMORIES.filter((m) => !!m.carrier && !this.have.has(m.id) && owns(m.carrier));
  }
}
