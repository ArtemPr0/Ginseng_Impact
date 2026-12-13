import { describe, expect, it } from 'vitest';
import { addNote, noteEntries } from './Notes';
import { WorldState } from './WorldState';

describe('journal notes (review G6, round 10)', () => {
  it('a note is kept once, in the order it was written, among the world flags (so the save keeps it)', () => {
    const flags = new Set<string>(['licked']);
    expect(addNote(flags, 'Verdigris wants a new book.')).toBe(true);
    expect(addNote(flags, 'Enlisted in Hollow Jack\'s army of one.')).toBe(true);
    expect(addNote(flags, 'Verdigris wants a new book.')).toBe(false);
    expect(noteEntries(flags)).toEqual([
      { title: 'Note', objective: 'Verdigris wants a new book.', done: false, kind: 'note' },
      { title: 'Note', objective: 'Enlisted in Hollow Jack\'s army of one.', done: false, kind: 'note' },
    ]);
  });

  it('survives a world-state round trip', () => {
    const w = new WorldState();
    addNote(w.flags, 'The Old Ledger, a century of debts.');
    const back = new WorldState();
    back.restore(w.snapshot());
    expect(noteEntries(back.flags).map((e) => e.objective)).toEqual(['The Old Ledger, a century of debts.']);
  });

  it('nothing but notes is listed', () => {
    expect(noteEntries(new Set(['licked', 'mem-yeti']))).toEqual([]);
  });
});
