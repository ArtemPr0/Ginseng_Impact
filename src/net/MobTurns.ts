/**
 * The order the host walks its mobs in for one `mobs` message: from `cursor` round to the end and back to the start.
 * Each message is capped (NetGame MOBS_PER_MSG), so the next one starts past the last mob sent and every mob in range
 * gets its turn (the review of 2026-11-22: always starting at 0 left the mobs past the cap frozen on a guest's screen,
 * and a mob killed there stood up again from its last snapshot).
 */
export function turnOrder(n: number, cursor: number): number[] {
  const out: number[] = [];
  if (n <= 0) return out;
  const s = ((cursor % n) + n) % n;
  for (let i = 0; i < n; i++) out.push((s + i) % n);
  return out;
}
