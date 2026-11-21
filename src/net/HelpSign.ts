/**
 * The loud "needs help" sign on a downed co-op friend (the playtest of 2026-11-21: a fallen friend was easy to miss):
 * what their tag says, what the downed player's own screen says, and when the heartbeat sounds.
 */
import { REVIVE_RANGE } from './NetGame';

/** Seconds between heartbeats while a friend lies down out of reach. */
export const HELP_PING_EVERY = 4;

const clock = (s: number) => { const n = Math.ceil(s); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };

/** Their tag's line: how to revive them when near, else HELP!, the time they have left and how far they are. */
export function helpPrompt(dist: number, left: number | null): string {
  if (dist < REVIVE_RANGE) return 'HOLD Q TO REVIVE';
  return `HELP!${left !== null ? ` ${clock(left)}` : ''} · ${Math.round(dist)} m`;
}

/** The downed player's own screen: waiting for help, for how long. */
export function downedSelf(left: number): { title: string; line: string } {
  return { title: 'YOU ARE DOWN', line: `Waiting for help · ${clock(left)} · a friend can hold Q next to you` };
}

/** True when the heartbeat should sound now (`t` and `last` in seconds). */
export function helpPing(t: number, last: number, anyDown: boolean, inReach: boolean): boolean {
  return anyDown && !inReach && t - last >= HELP_PING_EVERY;
}
