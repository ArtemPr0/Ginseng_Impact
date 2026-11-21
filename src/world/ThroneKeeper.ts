/**
 * Sir Bonesworth, the skeleton keeping the castle hall's throne warm (the playtest of 2026-11-14: the hall was "just a
 * big crown on top of empty throne ... add something hilarious and funny to surprise the player"). Round 2 of the co-op
 * playtest (2026-11-21): asked for the throne he rises from it and defends it, one hit breaks him into bones, and his
 * crown drops as a real item (`bonesworth-crown`, worn in the head slot). Sit in the throne wearing it and it answers
 * (CastleHall: a whoopee cushion and a launch, the moon laughing).
 */
export type KeeperState = 'seated' | 'up' | 'beaten';

export const TAKE_IT = "You're gonna have to take it from me.";
const YOU_HAVE_IT = 'You have my hat. I am cold now. Thank you SO much.';
const OCCUPIED = 'Occupied.';
const SITS = [
  'The throne remembers its king. Loudly.',
  'Every king gets that. Every single one.',
  'It does that. We do not talk about it.',
];

export class ThroneKeeper {
  state: KeeperState = 'seated';
  private sat = 0;

  /** What pressing F at the throne does now (`worn`: his crown is on this hero's head). */
  prompt(worn: boolean): string {
    return worn ? 'Sit on the throne' : 'Ask the skeleton for the throne';
  }

  /** Asking for the throne (`owns`: his crown is already this player's): he rises to fight for it (`fight`), or not. */
  ask(owns: boolean): { line: string; fight: boolean } {
    if (this.state !== 'seated') return { line: '', fight: false };
    if (owns) return { line: YOU_HAVE_IT, fight: false };
    this.state = 'up';
    return { line: TAKE_IT, fight: true };
  }

  /** His crown on his own skull: seated, and not already yours. */
  skullCrown(owns: boolean): boolean {
    return this.state === 'seated' && !owns;
  }

  /** One hit and he is a heap of bones. */
  beaten(): void { this.state = 'beaten'; }

  /** Back on his throne (pulled together again, or the fight was left). */
  seated(): void { this.state = 'seated'; }

  /** Sitting down: only a hero wearing his crown may; the keeper comments every time. */
  sit(worn: boolean): { ok: boolean; line: string } {
    if (!worn) return { ok: false, line: OCCUPIED };
    const line = SITS[this.sat % SITS.length];
    this.sat++;
    return { ok: true, line };
  }
}
