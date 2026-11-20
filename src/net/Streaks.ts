/**
 * Kill callouts for the announcer: first blood, double/triple/quad kills (each within MULTI_WINDOW of the last),
 * sprees without dying (a bounty from BOUNTY_AT: the bearer glows and is worth a bonus point to whoever ends it, a
 * "shutdown"), revenge on whoever killed you last. Pure; the host feeds it kills, everyone hears the calls.
 */
export const MULTI_WINDOW = 4;
export const BOUNTY_AT = 3;

export interface Callout {
  id: 'first-blood' | 'double' | 'triple' | 'quad' | 'spree' | 'rampage' | 'unstoppable' | 'moonlike' | 'shutdown' | 'revenge';
  text: string;
  /** The announcer line (audio/voices, 'call-<id>'). */
  voice: string;
  slot: number;
  big: boolean;
}

const LINES: Record<Callout['id'], string> = {
  'first-blood': 'First Blood', double: 'Double Kill', triple: 'Triple Kill', quad: 'Quad Kill', spree: 'Killing Spree',
  rampage: 'Rampage', unstoppable: 'Unstoppable', moonlike: 'Moonlike', shutdown: 'Shutdown', revenge: 'Revenge',
};
const SPREE: Array<[number, Callout['id']]> = [[3, 'spree'], [5, 'rampage'], [7, 'unstoppable'], [10, 'moonlike']];

interface KState { streak: number; multi: number; lastKillAt: number; killedBy: number }

export class Streaks {
  private first = true;
  private readonly k = new Map<number, KState>();

  private of(slot: number): KState {
    let s = this.k.get(slot);
    if (!s) this.k.set(slot, (s = { streak: 0, multi: 0, lastKillAt: -1e9, killedBy: -1 }));
    return s;
  }

  streak(slot: number): number { return this.of(slot).streak; }
  bounty(slot: number): boolean { return this.of(slot).streak >= BOUNTY_AT; }

  /** Extra points the calls are worth (a shutdown: one). */
  bonus(calls: Callout[]): number { return calls.some((c) => c.id === 'shutdown') ? 1 : 0; }

  /** `by` (-1: the world) killed `victim` at match time `t` (seconds): the calls to make. */
  kill(by: number, victim: number, t: number): Callout[] {
    const v = this.of(victim);
    const hadBounty = v.streak >= BOUNTY_AT;
    v.streak = 0;
    v.multi = 0;
    if (by < 0 || by === victim) return [];
    v.killedBy = by;
    const k = this.of(by);
    const out: Callout[] = [];
    const say = (id: Callout['id'], big = true) => out.push({ id, text: LINES[id], voice: `call-${id}`, slot: by, big });
    if (this.first) { this.first = false; say('first-blood'); }
    k.multi = t - k.lastKillAt <= MULTI_WINDOW ? k.multi + 1 : 1;
    k.lastKillAt = t;
    if (k.multi === 2) say('double');
    else if (k.multi === 3) say('triple');
    else if (k.multi >= 4) say('quad');
    k.streak++;
    for (const [n, id] of SPREE) if (k.streak === n) say(id);
    if (hadBounty) say('shutdown');
    if (k.killedBy === victim) { say('revenge', false); k.killedBy = -1; }
    return out;
  }
}

/** The slot in last place, three or more points behind the leader (-1 if nobody is that far behind). */
export function underdog(scores: Record<number, number>): number {
  const e = Object.entries(scores);
  if (e.length < 2) return -1;
  let lo = e[0], hi = e[0];
  for (const x of e) { if (x[1] < lo[1]) lo = x; if (x[1] > hi[1]) hi = x; }
  return hi[1] - lo[1] >= 3 && e.filter((x) => x[1] === lo[1]).length === 1 ? Number(lo[0]) : -1;
}
