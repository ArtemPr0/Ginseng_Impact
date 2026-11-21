/**
 * PvP damage. A hit on another player is worked out by the attacker's game exactly as on a mob (against PLAYER_DEF),
 * then scaled here and capped so no single blow takes more than `cap` of the victim's health: no one-shots, room to
 * dodge back. `spells` tweaks individual spells that are too much against a player (the black hole's swallow).
 */
export const PVP = {
  scale: 0.8,
  cap: 0.4,
  /** A thrown player hitting the ground or a wall: damage per m/s of impact speed past 8 m/s. */
  impact: 9,
  /** The arena's storm wall: share of max health per second outside. */
  storm: 0.1,
  /** A roll's own frames (s from its start, seen in the victim's pose): a blow inside them slips by; after them every
   *  blow lands, as the host decides (the playtest of 2026-11-21: blows that clearly hit did nothing for a second
   *  after a dodge, though the attacker was told they landed). */
  roll: 0.25,
  spells: { 'black-hole': 0.35, telekinesis: 0.5, 'blood-moon': 0.5, 'storm-tornado': 0.7 } as Record<string, number>,
};

export function pvpDamage(raw: number, victimMax: number, spell: string): number {
  if (raw <= 0) return 0;
  const k = PVP.scale * (PVP.spells[spell] ?? 1);
  return Math.max(1, Math.round(Math.min(raw * k, victimMax * PVP.cap)));
}
