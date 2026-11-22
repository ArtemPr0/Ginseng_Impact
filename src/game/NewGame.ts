/** Seconds the first press of New Game stays armed for the second. */
export const NEW_GAME_ARM = 3;

/**
 * New Game erases the save for good (Save.wipe and a reload), so it asks twice: the first press (the button or N)
 * only arms it, a second within NEW_GAME_ARM seconds starts over. Never while in a session with friends.
 * (The review of 2026-11-22: one stray N in the bag or on the pause screen wiped hours of play.)
 */
export class NewGameGuard {
  private armedAt = -Infinity;

  press(now: number, online: boolean): 'no' | 'arm' | 'go' {
    if (online) return 'no';
    if (now - this.armedAt <= NEW_GAME_ARM) { this.armedAt = -Infinity; return 'go'; }
    this.armedAt = now;
    return 'arm';
  }
}
