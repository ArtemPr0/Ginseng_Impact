/**
 * The journal's notes: what the dialogue books' 'journal:<text>' writes down (Story's `journal` hook). Kept among the
 * world flags as `note:<text>`, so the save carries them with no new field. Pure: no DOM, no three.js.
 */

const PREFIX = 'note:';

/** Writes a note down once; false when it was already there. */
export function addNote(flags: Set<string>, text: string): boolean {
  const key = PREFIX + text;
  if (flags.has(key)) return false;
  flags.add(key);
  return true;
}

/** The notes, oldest first, as journal rows (after the quests). */
export function noteEntries(flags: Iterable<string>): Array<{ title: string; objective: string; done: boolean; kind: 'note' }> {
  const out: Array<{ title: string; objective: string; done: boolean; kind: 'note' }> = [];
  for (const f of flags) if (f.startsWith(PREFIX)) out.push({ title: 'Note', objective: f.slice(PREFIX.length), done: false, kind: 'note' });
  return out;
}
