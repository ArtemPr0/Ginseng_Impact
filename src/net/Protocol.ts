/**
 * What goes over the wire. Session messages (hello, welcome, roster, ...) are Session's; everything a running game
 * says is a GameMsg, wrapped by Session in an envelope that says who sent it (the host stamps the sender, so nobody
 * can speak for someone else) and whom it is for.
 *
 * Numbers are rounded before sending (centimetres, milliradians, centiseconds): JSON over a data channel, small.
 */
import type { Mode as MoveMode } from '../player/CharacterController';

declare const __NET_BUILD__: string | undefined;
/** Two builds can only play together if they are the same build (the world, spawns and spells must match). */
export const NET_VERSION: string = typeof __NET_BUILD__ === 'string' ? __NET_BUILD__ : 'dev';

export type GameMode = 'coop' | 'ffa' | 'duo';
export type ArenaId = 'pit' | 'throne' | 'plaza' | 'bridge';
export const MODE_NAMES: Record<GameMode, string> = { coop: 'Co-op Adventure', ffa: 'Free-for-all', duo: '2v2 Rounds' };
export const MAX_PLAYERS = 4;

/** Player colours by slot, and the two team colours (2v2). */
export const SLOT_COLORS = [0x4fd8ff, 0xff5ad8, 0xffc84a, 0x7dff6a] as const;
export const TEAM_COLORS = [0x4f8dff, 0xff5a4f] as const;
export const TEAM_NAMES = ['Blue', 'Red'] as const;

export const r2 = (v: number): number => Math.round(v * 100) / 100;
export const r3 = (v: number): number => Math.round(v * 1000) / 1000;

/** Pose flags. */
export const POSE = { DOWN: 1, SHIELD: 2, BOUNTY: 4, SPECTATE: 8, DEAD: 16 } as const;

/** What a hero has on, in its pose (`gr`), so every screen draws it (the playtest of 2026-11-21): Wren's fungus walk
 *  growing under her, Croak in the sack, the crown worn, sitting in a ride (beside a friend on the cart, the boat),
 *  driving the cart (every screen's carriage goes where their seat on its bench says). */
/** (GUARD: a burst's opening frames, when no blow lands on its caster: the host judges PvP blows by it.) */
export const GEAR = { FUNGUS: 1, SACK: 2, CROWN: 4, RIDE: 8, CART: 16, GUARD: 32, SURF: 64 } as const;

/**
 * A hero as its owner sees it, 20 times a second: where, how it moves, what its body is doing (the Rig's pose
 * fields, ages in seconds at `ts`), its health. Optional fields are left out when idle.
 */
export interface PoseMsg {
  t: 'pose';
  /** Sender's send time (its own clock + its offset to the host's). */
  ts: number;
  x: number; y: number; z: number; yaw: number;
  vx: number; vy: number; vz: number;
  mode: MoveMode;
  hero: number;
  zone: string;
  hp: number; max: number;
  fl: number;
  atk?: number; ak?: number | 'skill' | 'heavy' | 'burst' | 'spell'; sp?: string; ad?: number; ch?: 1;
  bu?: [string, number]; hu?: [number, 0 | 1]; dg?: number; hold?: number; fk?: [number, number, number];
  /** Seconds since landing; climbing rate. */
  ld?: number; cr?: number;
  /** Arena rank and worn glow colour (PvP), for the name tag. */
  rk?: number; gl?: number;
  /** The winner's victory: their emote, and Orlan's float (metres). */
  em?: 'cheer' | 'dance'; lf?: number;
  /** GEAR bits (left out when nothing is on). */
  gr?: number;
  /** Seconds left of their dream (the Frog King's), whole; left out when not dreaming. */
  dl?: number;
}

export function roundPose(p: PoseMsg): PoseMsg {
  const o: PoseMsg = {
    t: 'pose', ts: Math.round(p.ts), x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r3(p.yaw),
    vx: r2(p.vx), vy: r2(p.vy), vz: r2(p.vz), mode: p.mode, hero: p.hero, zone: p.zone,
    hp: Math.round(p.hp), max: Math.round(p.max), fl: p.fl,
  };
  if (p.atk !== undefined) { o.atk = r2(p.atk); o.ak = p.ak; if (p.sp) o.sp = p.sp; if (p.ad !== undefined) o.ad = r2(p.ad); }
  if (p.ch) o.ch = 1;
  if (p.bu) o.bu = [p.bu[0], r2(p.bu[1])];
  if (p.hu) o.hu = [r2(p.hu[0]), p.hu[1]];
  if (p.dg !== undefined) o.dg = r2(p.dg);
  if (p.hold) o.hold = r2(p.hold);
  if (p.fk) o.fk = [r2(p.fk[0]), r2(p.fk[1]), r2(p.fk[2])];
  if (p.ld !== undefined && p.ld < 2) o.ld = r2(p.ld);
  if (p.cr) o.cr = r2(p.cr);
  if (p.rk) o.rk = p.rk;
  if (p.gl) o.gl = p.gl;
  if (p.em) o.em = p.em;
  if (p.lf) o.lf = r2(p.lf);
  if (p.gr) o.gr = p.gr;
  if (p.dl !== undefined && p.dl > 0) o.dl = Math.ceil(p.dl);
  return o;
}

export const MOB_STATES = ['idle', 'chase', 'windup', 'attack', 'recover', 'dead'] as const;
export const ELEMENTS = ['lunar', 'blood', 'astral', 'fog', 'stone', 'rot', 'tide'] as const;
export const PARTS = ['head', 'leftArm', 'rightArm', 'leftHand', 'rightHand', 'leftLeg', 'rightLeg'] as const;

/** One mob in the host's snapshot. */
export interface MobSnap {
  id: number; x: number; y: number; z: number; yaw: number;
  state: (typeof MOB_STATES)[number]; hp: number;
  aura: (typeof ELEMENTS)[number] | null; gauge: number;
  /** Parts lost, as bits over PARTS. */
  lost: number;
  /** Held or thrown (a hero carries it, it flies). */
  carried: boolean;
}
/** [id, x, y, z, yaw, state, hp, aura (-1 none), gauge, lost bits, carried] */
export type MobTuple = [number, number, number, number, number, number, number, number, number, number, 0 | 1];

export function packMob(m: MobSnap): MobTuple {
  return [m.id, r2(m.x), r2(m.y), r2(m.z), r3(m.yaw), MOB_STATES.indexOf(m.state), Math.round(m.hp),
    m.aura ? ELEMENTS.indexOf(m.aura) : -1, r2(m.gauge), m.lost, m.carried ? 1 : 0];
}

export function unpackMob(t: MobTuple): MobSnap {
  return {
    id: t[0], x: t[1], y: t[2], z: t[3], yaw: t[4], state: MOB_STATES[t[5]] ?? 'idle', hp: t[6],
    aura: t[7] >= 0 ? ELEMENTS[t[7]] ?? null : null, gauge: t[8], lost: t[9], carried: t[10] === 1,
  };
}

export const lostBits = (lost: Iterable<string>): number => {
  let b = 0;
  for (const p of lost) { const i = (PARTS as readonly string[]).indexOf(p); if (i >= 0) b |= 1 << i; }
  return b;
};
export const lostParts = (bits: number): string[] => PARTS.filter((_p, i) => bits & (1 << i));

type V3 = [number, number, number];

/** Everything a running game says (on 'r' unless noted). Sender is stamped by Session. */
export type GameMsg =
  | PoseMsg // 'u'
  | { t: 'mobs'; ts: number; m: MobTuple[] } // 'u', host
  /** A spell went off: its visuals replay on everyone else's screen (damage is the caster's to report). */
  | { t: 'cast'; hero: string; slot: number; from: V3; yaw: number; aim: V3; kick?: 1 }
  /** A shot (arrow, bolt, enemy projectile from the host): a cosmetic projectile elsewhere. */
  | { t: 'shot'; from: V3; v: V3; owner: 'player' | 'enemy'; kind: string; color: number; size: number; trail?: string; g: number }
  /** Melee, skill or burst: sounds and swing trails elsewhere (the body is in the pose). */
  | { t: 'swing'; kind: string; at: V3; yaw: number }
  /** The world broke here (applied by everyone but the sender). */
  | { t: 'break'; at: V3; r: number; kind: string; dir?: [number, number] }
  | { t: 'dig'; at: V3; r: number; d?: number; sc?: 'burnt' | 'frozen' }
  /** Host: a house (Breakables.keyOf) came down or stands again; everyone follows. */
  | { t: 'bstate'; k: string; st: 'rubble' | 'intact' }
  /** A world event everyone must see (Croak into a sack, out at `at` = x, y, z, yaw in `zone`; the crown worn or back
   *  on the keeper). `by`: whose it was, when the host replays it to a late joiner. */
  | { t: 'wev'; k: string; st: string; at?: number[]; zone?: string | null; by?: number }
  /** Host → all, once a second: each river boat's place along the river (m), so friends ride the same boat. */
  | { t: 'boats'; s: number[] }
  /** A player's leaderboard (Board.share): their own line and the best they know; `ask`: send yours back. */
  | { t: 'board'; l: unknown[]; ask?: 1 }
  /** A house lifted whole (telekinesis), and where it was set down. */
  | { t: 'lift'; k: string }
  /** Host, every few seconds: every house down now (a guest puts its world right by it). */
  | { t: 'bset'; k: string[] }
  | { t: 'land'; k: string; at: V3 }
  /** Guest → host: I hit this mob. */
  | { t: 'hit'; id: number; dmg: number; kb: number; dir: [number, number]; el: string | null; heavy: 0 | 1; crit: 0 | 1; at: V3 }
  /** Host → all: a mob died (by: slot of the killer, -1 none; near: slots near enough to share it). */
  | { t: 'kill'; id: number; by: number; near: number[]; boss: 0 | 1; kind: string; at: V3 }
  /** Host → all: a shared pile (co-op loot, one for everyone): each pickup's id, drop, where it starts, how it is thrown. */
  | { t: 'loot'; p: Array<{ id: number; d: unknown; at: V3; v: V3 }> }
  /** Guest → host: I grabbed shared pickup `id`. Host → all: it is `by`'s (gone from every other screen). */
  | { t: 'take'; id: number }
  | { t: 'taken'; id: number; by: number }
  /** Host → all: a mob came (dynamic spawns: summons, grave risers, a wave's typos; `run`: a runner, Typos.runnerOf) or
   *  went. Told again to a late joiner for each one still alive. */
  | { t: 'spawn'; id: number; kind: string; at: V3; yaw: number; summoned: 0 | 1; run?: 1 }
  | { t: 'despawn'; id: number }
  /** Host → one guest: a mob's blow (or the storm wall) on you. */
  | { t: 'hurt'; atk: number; el: string | null; by: string; kb?: [number, number]; pct?: number }
  /** Guest/host → host: I hit a player (PvP); host → victim: you were hit (after PvP tuning). */
  | { t: 'pvp'; victim: number; dmg: number; kb: number; dir: [number, number]; spell: string; by?: number; el?: string | null; fire?: 1 }
  /** You were thrown (telekinesis, a grab) at this velocity. */
  | { t: 'fling'; victim: number; v: V3; by?: number; spell?: string }
  /** Host → a guest: the host's boss `by` (netId; Big Gerald) has seized you, in its fight phase `ph`; by -1: let go. */
  | { t: 'grabbed'; by: number; ph: number }
  /** A rival held in another player's hand or mind (PvP), ~10 times a second: where it holds them (via the host). */
  | { t: 'hold'; victim: number; at: V3; by?: number }
  /** The Pit's frog `i` (PitFrogs), carried or flying, where its carrier has it (every screen keeps its own frogs). */
  | { t: 'frog'; i: number; at: V3 }
  /** A guest holds the host's mob `id` (Aldric's fist, Orlan's mind) at `at`, ~20 times a second; `mfling` throws it from `at`. */
  | { t: 'mhold'; id: number; at: V3 }
  | { t: 'mfling'; id: number; v: V3; at: V3 }
  /** Host → attacker: what their blow on `victim` did (dmg 0 + shield: a spawn shield took it; + dodge: they rolled). */
  | { t: 'pvpack'; victim: number; dmg: number; shield?: 1; dodge?: 1 }
  /** A player went down / died (by: slot, -1 the world) / was revived / respawned. */
  | { t: 'down'; slot: number; by: number; spell: string }
  | { t: 'revive'; slot: number; by: number }
  /** Host → all: the match (Match.ts state, whole). */
  | { t: 'match'; s: unknown }
  /** Host → all: a callout (Streaks) to show and say. */
  | { t: 'call'; text: string; voice?: string; slot?: number; big?: 1 }
  /** Rematch vote. */
  | { t: 'again'; yes: 0 | 1 }
  /** A marker in the world. */
  | { t: 'mark'; at: V3; kind: 'go' | 'enemy' | 'loot' }
  | { t: 'chat'; text: string }
  /** Host → all: quest stages (co-op story), the ending. */
  | { t: 'quests'; q: Record<string, string> }
  | { t: 'ending' }
  /** Host → all: co-op mob health scale (players present). */
  | { t: 'scale'; n: number }
  /** Combo reaction across players (shown to both). */
  | { t: 'combo'; name: string; with: number }
  /** Host → a guest: come to me (Join host). */
  | { t: 'follow'; at: V3; zone: string }
  /** Host → one player: (re)spawn here with this share of health (PvP). */
  | { t: 'place'; at: V3; yaw: number; share: number }
  /** Host → all: back to the lobby / the session is over for this match. */
  | { t: 'mode'; mode: GameMode; arena: ArenaId }
  /** A guest's own death message (co-op: downed, waiting for a revive). */
  | { t: 'downed'; slot: number; on: 0 | 1 };

export type GameMsgOf<K extends GameMsg['t']> = Extract<GameMsg, { t: K }>;
