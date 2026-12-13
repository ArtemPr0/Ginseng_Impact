/**
 * The small steps main.ts takes at two moments of a run, kept here so they can be tested: after a save is loaded
 * (quests.restore announces nothing, so what follows a quest's stage is set by hand) and after a hero switch.
 */

/** What a loaded save hands on to: the quests it restored, Adventures (Croak in or out of the sack), the Ending. */
export interface RestoreParts {
  quests: { stage(id: string): string };
  adventures: { restored(): void };
  ending: { restore(ended: boolean): void };
}

/** After `applySave`: Croak where the save left him (review G4), and the ending's after-look kept (review G5). */
export function afterRestore(p: RestoreParts): void {
  p.adventures.restored();
  p.ending.restore(p.quests.stage('silence') === 'ended');
}

/** After a hero switch: a spell the old hero released mid-swing is dropped, never cast as the new one (review N7). */
export function afterHeroSwitch(p: { spellBuffer: { done(): void } }): void {
  p.spellBuffer.done();
}
