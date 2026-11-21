/**
 * Which buttons the lobby's bottom row shows (NetHud.renderLobby). Opened from the pause screen mid-game it offers the
 * way back to the game, not a START (the playtest of 2026-11-21: there was no way back).
 */
export type LobbyButton = 'start' | 'wait' | 'back' | 'leave';

export function lobbyButtons(v: { isHost: boolean; playing: boolean }): { buttons: LobbyButton[]; modesLocked: boolean } {
  if (v.playing) return { buttons: ['back', 'leave'], modesLocked: true };
  return { buttons: [v.isHost ? 'start' : 'wait', 'leave'], modesLocked: !v.isHost };
}
