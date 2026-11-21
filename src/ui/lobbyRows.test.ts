import { describe, expect, it } from 'vitest';
import { lobbyButtons } from './lobbyRows';

describe('the lobby\'s buttons (the playtest of 2026-11-21: opened mid-game, it had no way back)', () => {
  it('mid-game: back to the game first, then leave; no start, and the mode is not for changing', () => {
    expect(lobbyButtons({ isHost: true, playing: true })).toEqual({ buttons: ['back', 'leave'], modesLocked: true });
    expect(lobbyButtons({ isHost: false, playing: true })).toEqual({ buttons: ['back', 'leave'], modesLocked: true });
  });
  it('before the start: the host starts, a guest waits', () => {
    expect(lobbyButtons({ isHost: true, playing: false })).toEqual({ buttons: ['start', 'leave'], modesLocked: false });
    expect(lobbyButtons({ isHost: false, playing: false })).toEqual({ buttons: ['wait', 'leave'], modesLocked: true });
  });
});
