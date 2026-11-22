/**
 * The mobs' net ids as a session starts (the review of 2026-11-22). Ids below `statics` are the world's own spawns, the
 * same on every machine. A guest's other mobs (summons, grave risers it raised playing solo) become local-only (-1):
 * the host numbers its own late spawns from the same range, and a clash drove the wrong mob or hid the host's. A host,
 * new or one taking a room over, numbers its next spawns past every id in use.
 */
export function onlineIds(ids: number[], role: 'host' | 'guest', statics: number, next: number): { ids: number[]; next: number } {
  if (role === 'guest') return { ids: ids.map((id) => (id >= statics ? -1 : id)), next };
  let top = next;
  for (const id of ids) if (id >= top) top = id + 1;
  return { ids: ids.slice(), next: top };
}
