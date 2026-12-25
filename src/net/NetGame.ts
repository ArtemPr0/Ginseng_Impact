/**
 * A running multiplayer game: what this machine says and does with what the others say. It sits between the Session
 * (who is here, the wire) and the game (a NetWorld port main.ts implements), and it is the CombatSystem's `net`.
 *
 * Who decides what:
 * - everyone: their own movement, health, hits (what you see is what you hit), spells; a pose 20 times a second;
 * - the host: the mobs (AI, health, deaths, dynamic spawns: 10 Hz snapshots), the PvP match (Match.ts), streaks, who
 *   gets to hurt whom (teams, shields), PvP damage (PvpTuning), respawns.
 * A guest's blow on a mob is felt at once and resolved by the host; a blow on another player goes through the host to
 * that player, whose game applies it. Deaths of mobs come from the host to everyone.
 */
import { turnOrder } from './MobTurns';
import { FROGS } from '../combat/PitFrogs';
import type { CombatNet } from '../combat/CombatSystem';
import type { Enemy } from '../combat/Enemy';
import type { EnemyState } from '../combat/EnemyBrain';
import type { Element } from '../combat/Elements';
import type { Aura } from '../combat/Elements';
import { ARENAS, ARENA_ONLY_ZONES, type Arena } from '../data/arenas';
import { INTERP_DELAY, SnapBuffer } from './Interp';
import { Match, stormRadius, type MatchState } from './Match';
import { GEAR, POSE, lostParts, packMob, roundPose, unpackMob, type ArenaId, type GameMode, type GameMsg, type GameMsgOf, type MobSnap, type PoseMsg } from './Protocol';
import { PVP, pvpDamage } from './PvpTuning';
import { SHARE_RANGE, coopHpScale } from './Scaling';
import type { Session, StartInfo } from './Session';
import { Streaks, underdog, type Callout } from './Streaks';

type V3 = [number, number, number];
type Pt = { x: number; y: number; z: number };
/** A frog message that makes sense: one of the Pit's frogs, somewhere real. */
const okFrog = (m: { i: unknown; at: unknown }) => Number.isInteger(m.i) && (m.i as number) >= 0 && (m.i as number) < FROGS && okV3(m.at);
const okV3 = (a: unknown): a is V3 => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x));

export const POSE_EVERY = 50;
export const MOBS_EVERY = 100;
export const MATCH_EVERY = 250;
export const MOB_RANGE = 130;
/** A mob that hasn't changed is still sent this often (the 'u' channel loses some). */
const MOB_REFRESH = 1000;
/** The most mobs one `mobs` message carries (the rest wait their turn: MobTurns). A typo wave's co-op cap keeps the
 *  whole Glyph Gorge within one (game/TypoWave TYPO_CAP.coop). */
export const MOBS_PER_MSG = 70;
export const REVIVE_HOLD = 3;
/** The revive key: held next to a downed friend (Q: F is every door, talk and chest nearby; the playtest of 2026-11-21). */
export const REVIVE_KEY = 'KeyQ';
export const REVIVE_RANGE = 2.6;
/** How often the host sends its whole list of houses down (ms). */
const BSET_EVERY = 5000;
export const COOP_DOWN = 30;
const STORM_EVERY = 0.5;
/** A blow from another player this recent gets the credit for a fall, a storm death. */
const CREDIT = 6;

/** The local player as the pose says it (without its header and flags). */
export type LocalPose = Omit<PoseMsg, 't' | 'ts' | 'fl'>;

/** What the game does for the session (main.ts; a fake in the tests). */
export interface NetWorld {
  /** Out of an arena-only realm (the Pit) to the last spot in the world it stood on (or the spawn). */
  leaveArena(): void;
  /** Taken to (x, z) in `zone` (a co-op guest left in the Pit, to the host). */
  goTo(at: Pt, zone: string): void;
  now(): number;
  pose(): LocalPose;
  /** The local hero is down (fallen, waiting). */
  heroDown(): boolean;
  /** Another hero of this party can still take over (co-op: no down while there is). */
  partyCanSwitch(): boolean;
  /** Back up with `share` of health, at `at` if given (respawn, a revive). */
  respawn(share: number, at?: Pt, yaw?: number): void;
  /** A mob's blow from the host. */
  hurt(atk: number, element: Element | null, by: string, kb?: { x: number; z: number }): void;
  /** A blow from another player, tuned. */
  pvpHurt(dmg: number, kb: { x: number; z: number }, strength: number, by: string): boolean;
  /** Thrown by another player. */
  fling(v: Pt): void;
  /** Movement held (the 3-2-1). */
  freeze(on: boolean): void;
  /** Held in another player's hand or mind (PvP): pinned at `at`; null: let go. */
  held(at: Pt | null): void;
  /** Seized by the host's boss `e` (Big Gerald) in its phase: the local game lifts, swings and throws; null: let go. */
  seized?(e: Enemy | null, phase?: number): void;
  /** A guest threw this host's mob with velocity `v`: fly it here (the host's carry lands it, hurts it, breaks things). */
  throwMob(e: Enemy, v: Pt): void;
  /** Another player carries or threw the Pit's frog `i`: it is at `at` now. */
  frogAt?(i: number, at: Pt): void;
  /** Puts the local player on hero `i` (the one they picked in the lobby; it stays for the whole game). */
  setHero(i: number): void;
  // ---- others ----
  remotePose(slot: number, p: PoseMsg): void;
  remoteGone(slot: number): void;
  remoteCast(slot: number, m: GameMsgOf<'cast'>): void;
  remoteShot(m: GameMsgOf<'shot'>): void;
  remoteBreak(m: GameMsgOf<'break'>): void;
  remoteDig(m: GameMsgOf<'dig'>): void;
  /** The host's word on a house (down, or standing again). */
  remoteState(key: string, state: 'rubble' | 'intact'): void;
  /** A friend's world event (Croak in their sack or out of it; the crown on their head or back on the keeper). */
  worldEvent(k: string, st: string, at: number[] | undefined, zone: string | null, from: number): void;
  /** The river boats' places along the river here (host: sent out), and the host's to follow (guests). */
  boats(): number[];
  followBoats(s: number[]): void;
  remoteLift(key: string, by: number): void;
  /** The host's list of every house down now. */
  reconcile(keys: string[]): void;
  remoteLand(key: string, at: Pt): void;
  /** Host: the houses down now (told to a player who joins late). */
  brokenKeys(): string[];
  /** The leaderboard lines this player shares, and lines another brought (Board). */
  boardOut(): unknown[];
  boardIn(lines: unknown[]): void;
  /** A remote player's position as drawn. */
  remoteAt(slot: number): Pt | null;
  // ---- mobs ----
  mobs(): Enemy[];
  enemyByNet(id: number): Enemy | undefined;
  netHit(e: Enemy, dmg: number, kb: { x: number; z: number }, strength: number, element: Element | null, heavy: boolean, crit: boolean, by: number, at: Pt): void;
  netKilled(e: Enemy, near: boolean, by: number): void;
  netSpawn(id: number, kind: string, x: number, z: number, yaw: number, summoned: boolean, runner?: boolean): void;
  /** Host: the living mobs the world did not start with (the risen dead, a wave's typos). */
  runtimeMobs?(): Enemy[];
  despawn(e: Enemy): void;
  sever(e: Enemy, part: string): void;
  setCoopScale(scale: (boss: boolean) => number): void;
  // ---- PvP ----
  /** Into the arena (mobs put away, rivals made) or out of it (null). */
  arena(a: Arena | null, rivals: Array<{ slot: number; name: string }>): void;
  // ---- the screen ----
  feed(killer: number, spell: string, victim: number): void;
  call(c: { text: string; voice?: string; slot?: number; big?: boolean }): void;
  toast(text: string, color?: number): void;
  mark(slot: number, at: Pt, kind: 'go' | 'enemy' | 'loot'): void;
  chat(slot: number, text: string): void;
  hitmark(kill: boolean): void;
  matchChanged(s: MatchState | null): void;
  /** The session ended for this match: the podium (s), or back to the lobby (null). */
  over(s: MatchState): void;
  /** Revive progress over a teammate (0..1), or null. */
  reviving(slot: number | null, t: number): void;
  /** The host's word on this player's blow on `victim`: `dmg` landed, or a spawn shield took it, or they rolled clear. */
  pvpLanded(victim: number, dmg: number, shield: boolean, dodged: boolean): void;
  /** Guest: the host's shared pile (co-op loot, `d` unchecked), to throw here as it was thrown there. */
  netLoot(p: SharedLoot[]): void;
  /** Host: `by` grabbed shared pickup `id`: true if it still lay here (now gone here; it is theirs). */
  lootAsked(id: number, by: number): boolean;
  /** Guest: shared pickup `id` was taken (`mine`: by this player, into their bag). */
  lootTaken(id: number, mine: boolean): void;
}

/** A pickup of a shared pile on the wire (`d`: its drop, checked by the world before it is thrown). */
export interface SharedLoot { id: number; d: unknown; at: V3; v: V3 }

interface MobBuf { buf: SnapBuffer<MobSnap>; lost: number }

export class NetGame implements CombatNet {
  readonly role: 'host' | 'guest';
  mode: GameMode = 'coop';
  arenaId: ArenaId = 'pit';
  match: Match | null = null;
  streaks = new Streaks();
  private readonly mobBufs = new Map<number, MobBuf>();
  private readonly sent = new Map<number, { key: string; at: number }>();
  private poseAt = 0;
  private mobsAt = 0;
  private bsetAt = 0;
  private matchAt = 0;
  private lastHit: { by: number; spell: string; at: number } | null = null;
  /** Co-op: downed (seconds left before getting up next to the host), or null. */
  downFor: number | null = null;
  /** Host: spawns just handed out (slot → where, when): a burst of places (a match start, a new round) spreads out. */
  private placed = new Map<number, { x: number; z: number; t: number }>();
  /** Host: the health share a refreshing player left with (kept across the refresh: no free heal). */
  private rejoinShare = new Map<number, number>();
  /** Who is down, as the others say (co-op and 2v2: who can be revived). */
  readonly downed = new Set<number>();
  /** When each downed friend went down (this machine's clock, ms): the help sign counts their time down. */
  private readonly downedAt = new Map<number, number>();
  private reviveT = 0;
  private reviveOf = -1;
  private stormT = 0;
  private wasCountdown = false;
  private overShown = false;
  readonly again = new Set<number>();
  private readonly poses = new Map<number, PoseMsg>();
  /** Co-op guest who started in an arena-only realm: taken to the host once the host stands somewhere real. */
  private followHost = false;
  /** Host: the latest world event of each kind, and whose (a late joiner is told them). */
  private boatsAt = -Infinity;
  private readonly wevs = new Map<string, { st: string; at?: number[]; zone?: string | null; by: number; k?: string }>();

  constructor(readonly s: Session, readonly w: NetWorld) {
    this.role = s.role;
    s.onGame((from, m) => this.receive(from, m));
    s.onLeave((slot, again) => this.left(slot, again));
    s.onJoin((slot, again) => this.joined(slot, again));
  }

  get slot(): number { return this.s.slot; }
  get versus(): boolean { return this.mode !== 'coop'; }
  get arenaDef(): Arena { return ARENAS[this.arenaId]; }
  private hostNow(): number { return this.role === 'host' ? this.w.now() : this.s.clock.hostNow(this.w.now()); }
  private name(slot: number): string { return this.s.member(slot)?.name ?? (slot < 0 ? 'The storm' : `Player ${slot + 1}`); }

  /** The match started (or a late join into one). */
  begin(info: StartInfo): void {
    this.mode = info.mode;
    this.arenaId = info.arena;
    this.overShown = false;
    // (Nothing of the last match carries over: its state, its streaks, the 3-2-1 hold, the mobs' buffers.)
    this.matchState = null;
    this.wasCountdown = false;
    this.streaks = new Streaks();
    this.mobBufs.clear();
    this.sent.clear();
    this.again.clear();
    this.downed.clear();
    this.downFor = null;
    this.lastHit = null;
    // (Poses from the last match would send a follower to where the host stood in it.)
    this.poses.clear();
    // (Everyone plays the hero they picked in the lobby, and only that one: playtest 2026-11-20.)
    const mine = this.s.me?.hero;
    if (mine !== undefined) this.w.setHero(mine);
    if (this.versus) {
      if (this.role === 'host') {
        const slots = this.s.members.map((m) => m.slot);
        const teams = Object.fromEntries(this.s.members.map((m) => [m.slot, m.team])) as Record<number, 0 | 1>;
        this.match = new Match({ mode: this.mode as 'ffa' | 'duo', slots, teams });
        this.match.onRespawn = (slot) => this.place(slot, 1);
        this.match.onRound = (side) => this.broadcastCall(
          side === -1 ? { text: 'Round drawn', voice: 'call-draw', big: true }
          : this.mode === 'duo' ? { text: `Team ${side === 0 ? 'Blue' : 'Red'} takes the round`, voice: `call-round-${side === 0 ? 'blue' : 'red'}`, big: true }
          : { text: `${this.name(side)} takes the round`, voice: 'call-last', slot: side, big: true });
        this.match.onOver = () => this.shareMatch();
        // Everyone at their spawn for the 3-2-1.
        for (const m of this.s.members) this.place(m.slot, 1);
        this.shareMatch();
      } else this.match = null;
      const rivals = this.s.members.filter((m) => m.slot !== this.slot && !(this.mode === 'duo' && m.team === this.s.me?.team)).map((m) => ({ slot: m.slot, name: m.name }));
      this.w.arena(this.arenaDef, rivals);
    } else {
      this.match = null;
      this.w.arena(null, []);
      if (this.role === 'host') this.rescale();
      // (Mobs risen before the game began, the host playing alone: nobody was there to hear of them.)
      if (this.role === 'host') this.tellSpawns();
      // Nobody stays in the Pit for an adventure (the playtest of 2026-11-21: co-op after PvP kept everyone there,
      // and a guest who refreshed came back into the arena): the host walks out to where it last stood, the others
      // come to the host.
      const inPit = ARENA_ONLY_ZONES.has(this.w.pose().zone);
      if (this.role === 'host') { if (inPit) this.w.leaveArena(); this.followHost = false; } else this.followHost = inPit;
    }
  }

  /** Out of the match (back to the lobby, the session over). */
  end(): void {
    this.match = null;
    this.matchState = null;
    this.wasCountdown = false;
    this.mobBufs.clear();
    this.downed.clear();
    this.downFor = null;
    this.w.arena(null, []);
    this.w.freeze(false);
    this.w.matchChanged(null);
    // (A guest's too: the scale the host gave it stayed after the session, and every mob risen later alone had co-op health.)
    this.w.setCoopScale(() => 1);
    if (this.role === 'host') this.s.send({ t: 'scale', n: 1 });
    // (Out of the Pit on the way out: alone it is a sealed arena with no door, a soft-lock.)
    if (ARENA_ONLY_ZONES.has(this.w.pose().zone)) this.w.leaveArena();
  }

  // ---- per fixed step ----
  update(dt: number): void {
    this.s.tick();
    const now = this.w.now();
    if (this.s.phase !== 'playing') return;
    if (this.followHost) {
      const h = this.poses.get(0);
      if (h && !ARENA_ONLY_ZONES.has(h.zone)) { this.followHost = false; this.w.goTo({ x: h.x + 1.5, y: h.y, z: h.z + 1.5 }, h.zone); }
    }
    if (now - this.poseAt >= POSE_EVERY) { this.poseAt = now; this.sendPose(); }
    if (this.role === 'host') {
      for (const [e, at] of this.guestHeld) if (now - at > 600 || !e.alive) { e.held = false; this.guestHeld.delete(e); }
      if (!this.versus && now - this.mobsAt >= MOBS_EVERY) { this.mobsAt = now; this.sendMobs(now); }
      if (now - this.bsetAt >= BSET_EVERY) { this.bsetAt = now; this.s.send({ t: 'bset', k: this.w.brokenKeys() }); }
      if (!this.versus && now - this.boatsAt >= 1000) { this.boatsAt = now; const b = this.w.boats(); if (b.length) this.s.send({ t: 'boats', s: b.map((v) => Math.round(v * 100) / 100) }, 'u'); }
      if (this.match) {
        // (Health left decides a round that runs out of time.)
        const mine = this.w.pose();
        for (const m of this.s.members) {
          const p = m.slot === this.slot ? mine : this.poses.get(m.slot);
          if (p) this.match.setHp(m.slot, p.max > 0 ? Math.max(0, p.hp) / p.max : 0);
        }
        this.match.update(dt);
        if (now - this.matchAt >= MATCH_EVERY) { this.matchAt = now; this.shareMatch(); }
      }
    }
    const ms = this.matchState;
    if (ms) {
      const cd = ms.phase === 'countdown';
      if (cd !== this.wasCountdown) { this.wasCountdown = cd; this.w.freeze(cd); }
      if (ms.phase === 'over' && !this.overShown) { this.overShown = true; this.w.over(ms); }
      this.storm(dt, ms);
      // (Bled out, or the round ended: no longer someone to pick up.)
      for (const slot of this.downed) if (!ms.p[slot]?.down) this.downed.delete(slot);
    }
    if (this.downFor !== null) {
      this.downFor -= dt;
      if (this.downFor <= 0) this.getUp(0.5, true);
    }
    this.reviveStep(dt);
  }

  /** The match as this machine knows it (the host's, or its latest copy). */
  matchState: MatchState | null = null;

  private sendPose(): void {
    const p = this.w.pose();
    let fl = 0;
    if (this.w.heroDown()) fl |= this.downFor !== null || this.matchState?.p[this.slot]?.down ? POSE.DOWN : POSE.DEAD;
    const me = this.matchState?.p[this.slot];
    if (me?.shield) fl |= POSE.SHIELD;
    if (me?.spectator) fl |= POSE.SPECTATE;
    if (this.versus && this.streaks.bounty(this.slot)) fl |= POSE.BOUNTY;
    this.s.send(roundPose({ ...p, t: 'pose', ts: this.hostNow(), fl }), 'u');
  }

  /** Where the next `mobs` message starts in the mob list (MobTurns.turnOrder). */
  private mobCursor = 0;

  private sendMobs(now: number): void {
    const players: Pt[] = [this.w.pose()];
    for (const m of this.s.members) if (m.slot !== 0) { const a = this.w.remoteAt(m.slot); if (a) players.push(a); }
    if (players.length < 2) return;
    const out = [];
    const mobs = this.w.mobs();
    for (const i of turnOrder(mobs.length, this.mobCursor)) {
      const e = mobs[i];
      if (e.netId < 0 || e.rival >= 0) continue;
      if (!players.some((p) => Math.hypot(p.x - e.pos.x, p.z - e.pos.z) < MOB_RANGE)) continue;
      const t = packMob({
        id: e.netId, x: e.pos.x, y: e.pos.y, z: e.pos.z, yaw: e.yaw, state: e.brain.state as MobSnap['state'], hp: e.hp,
        aura: (e.aura?.element as MobSnap['aura']) ?? null, gauge: e.aura?.gauge ?? 0, lost: lostMask(e.lost), carried: !!e.held,
      });
      const key = t.join(',');
      const last = this.sent.get(e.netId);
      if (last && last.key === key && now - last.at < MOB_REFRESH) continue;
      this.sent.set(e.netId, { key, at: now });
      out.push(t);
      // (Full: the next message starts past this one, so the mobs after it get their turn.)
      if (out.length >= MOBS_PER_MSG) { this.mobCursor = i + 1; break; }
    }
    if (out.length) this.s.send({ t: 'mobs', ts: now, m: out }, 'u');
  }

  private shareMatch(): void {
    if (!this.match) return;
    this.matchState = this.match.s;
    this.s.send({ t: 'match', s: this.match.s });
    this.w.matchChanged(this.match.s);
  }

  // ---- CombatNet ----
  puppet(e: Enemy, dt: number): void {
    const b = this.mobBufs.get(e.netId);
    const s = b?.buf.sample(this.hostNow());
    // (No sample: hold still, with the host's last word on its health, not our own guess: that would end a hold.)
    if (!b || !s) { e.netDrive(e.pos.x, e.pos.y, e.pos.z, e.yaw, e.brain.state, Number.isFinite(e.hostHp) ? e.hostHp : e.hp, e.aura, false, dt); return; }
    const d = s.data;
    const aura: Aura | null = d.aura ? ({ ...(e.aura ?? {}), element: d.aura, gauge: d.gauge } as Aura) : null;
    e.netDrive(s.x, s.y, s.z, s.yaw, d.state as EnemyState, d.hp, aura, d.carried, dt);
    if (d.lost !== b.lost) {
      for (const part of lostParts(d.lost & ~b.lost)) this.w.sever(e, part);
      b.lost = d.lost;
    }
  }

  hit(e: Enemy, dmg: number, kb: { x: number; z: number }, strength: number, element: Element | null, heavy: boolean, crit: boolean, at: Pt): void {
    this.s.sendTo(0, { t: 'hit', id: e.netId, dmg: Math.round(dmg), kb: r2(strength), dir: [r2(kb.x), r2(kb.z)], el: element, heavy: heavy ? 1 : 0, crit: crit ? 1 : 0, at: v3(at) });
  }

  pvp(e: Enemy, dmg: number, kb: { x: number; z: number }, strength: number, spell: string, element: Element | null): void {
    const m: GameMsgOf<'pvp'> = { t: 'pvp', victim: e.rival, dmg: Math.round(dmg), kb: r2(strength), dir: [r2(kb.x), r2(kb.z)], spell, el: element };
    if (this.role === 'host') this.resolvePvp(0, m);
    else this.s.sendTo(0, m);
  }

  /** How many rolls a kill's loot gets: one for each player near it (co-op: one shared pile, more with more friends). */
  lootRolls(e: { pos: { x: number; z: number } }): number {
    let n = 0;
    for (const m of this.s.members) {
      const at = m.slot === this.slot ? this.w.pose() : this.w.remoteAt(m.slot);
      if (at && Math.hypot(at.x - e.pos.x, at.z - e.pos.z) <= SHARE_RANGE) n++;
    }
    return Math.max(1, n);
  }

  /** Host: a shared pile thrown here, the same to every guest (the playtest of 2026-11-21: one pile for everyone). */
  loot(list: Array<{ id: number; drop: unknown; at: V3; vel: V3 }>): void {
    if (this.role !== 'host' || !list.length) return;
    this.s.send({ t: 'loot', p: list.map((q) => ({ id: q.id, d: q.drop, at: q.at, v: q.vel })) });
  }

  /** A grab of shared pickup `id`: the host decides at once (and tells everyone); a guest asks the host (false). */
  claimLoot(id: number): boolean {
    if (this.role === 'host') { this.s.send({ t: 'taken', id, by: this.slot }); return true; }
    this.s.sendTo(0, { t: 'take', id });
    return false;
  }

  killed(e: Enemy, by: number): void {
    // (A mob only this machine has, netId -1: nobody else can know it. Sent, each guest killed its own first -1 mob.)
    if (e.netId < 0) return;
    const near: number[] = [];
    for (const m of this.s.members) {
      const at = m.slot === this.slot ? this.w.pose() : this.w.remoteAt(m.slot);
      if (at && Math.hypot(at.x - e.pos.x, at.z - e.pos.z) <= SHARE_RANGE) near.push(m.slot);
    }
    this.s.send({ t: 'kill', id: e.netId, by, near, boss: e.def.boss ? 1 : 0, kind: e.def.kind, at: [r2(e.pos.x), r2(e.pos.y), r2(e.pos.z)] });
  }

  spawned(e: Enemy): void {
    this.s.send(spawnMsg(e));
  }

  /**
   * Host: every mob that came after the world began and still lives (the risen dead, a wave's typos), told again where
   * it is now: to `slot` (a late joiner, who never heard its spawn and so never drew it), or to everyone.
   */
  private tellSpawns(slot?: number): void {
    for (const e of this.w.runtimeMobs?.() ?? []) {
      if (e.netId < 0) continue;
      if (slot === undefined) this.s.send(spawnMsg(e)); else this.s.sendTo(slot, spawnMsg(e));
    }
  }

  despawned(e: Enemy): void {
    this.s.send({ t: 'despawn', id: e.netId });
  }

  cast(hero: string, slot: number, aim: Pt, kick: boolean): void {
    const p = this.w.pose();
    this.s.send({ t: 'cast', hero, slot, from: [r2(p.x), r2(p.y), r2(p.z)], yaw: r2(p.yaw), aim: v3(aim), ...(kick ? { kick: 1 as const } : {}) });
  }

  shot(from: Pt, vel: Pt, owner: 'player' | 'enemy', kind: string, color: number, size: number, trail: string | undefined, gravity: number): void {
    this.s.send({ t: 'shot', from: v3(from), v: v3(vel), owner, kind, color, size: r2(size), ...(trail ? { trail } : {}), g: r2(gravity) });
  }

  private markDown(slot: number): void {
    if (!this.downed.has(slot)) this.downedAt.set(slot, this.w.now());
    this.downed.add(slot);
  }

  /** Seconds a downed friend has before they get up by the host on their own (COOP_DOWN), or null if they stand. */
  downLeft(slot: number): number | null {
    // (Co-op only: in 2v2 the match decides who gets up, so there is no clock to show.)
    if (!this.downed.has(slot) || slot === this.slot || this.versus) return null;
    const at = this.downedAt.get(slot);
    return at === undefined ? COOP_DOWN : Math.max(0, COOP_DOWN - (this.w.now() - at) / 1000);
  }

  /** The local hero fell. True: held down here until a respawn or a revive (no party switch, no wipe). */
  down(): boolean {
    if (!this.versus) {
      // (Alone: nobody to revive you, an ordinary death.)
      if (this.s.members.length < 2) return false;
      // (One hero each: no switching to the next on a death; a friend revives you, or you get up by the host.)
      this.downFor = COOP_DOWN;
      this.s.send({ t: 'downed', slot: this.slot, on: 1 });
      this.w.toast('You are down: a friend can hold Q next to you to revive you', 0xff8a8a);
      return true;
    }
    const credit = this.lastHit && this.w.now() - this.lastHit.at < CREDIT * 1000 ? this.lastHit : null;
    const m: GameMsgOf<'down'> = { t: 'down', slot: this.slot, by: credit?.by ?? -1, spell: credit?.spell ?? 'the fall' };
    this.lastHit = null;
    if (this.role === 'host') { this.s.send(m); this.died(m); }
    // (The host relays it to the others, never back: this player's own feed shows it here.)
    else { this.s.send(m); this.w.feed(m.by, m.spell, m.slot); }
    return true;
  }

  /** A guest holds the host's mob `e` (by its fist or mind) at `at`: the host pins it there for everyone. */
  holdMob(e: Enemy, at: Pt): void {
    if (this.role !== 'guest' || e.netId < 0) return;
    const now = this.w.now();
    if (now - (this.mholdAt.get(e.netId) ?? -Infinity) < 50) return;
    this.mholdAt.set(e.netId, now);
    this.s.sendTo(0, { t: 'mhold', id: e.netId, at: v3(at) }, 'u');
  }
  private readonly mholdAt = new Map<number, number>();

  /** A guest let go of the host's mob `e` with velocity `v` from `at`: the host flies it from there. */
  flingMob(e: Enemy, v: Pt, at: Pt): void {
    if (this.role !== 'guest' || e.netId < 0) return;
    this.mholdAt.delete(e.netId);
    this.s.sendTo(0, { t: 'mfling', id: e.netId, v: v3(v), at: v3(at) });
  }

  /** Host: mobs held by a guest, and when the last hold came (let go 0.6 s after the holds stop). */
  private readonly guestHeld = new Map<Enemy, number>();

  /** This player holds rival `e` at `at` (a fist, the mind's grip): their own game pins them there. */
  hold(e: Enemy, at: Pt): void {
    if (e.rival < 0) return;
    const now = this.w.now();
    if (now - (this.holdAt.get(e.rival) ?? -Infinity) < 80) return;
    this.holdAt.set(e.rival, now);
    const m: GameMsgOf<'hold'> = { t: 'hold', victim: e.rival, at: v3(at), by: this.slot };
    if (this.role === 'host') this.applyHold(0, m); else this.s.sendTo(0, m, 'u');
  }
  private readonly holdAt = new Map<number, number>();

  private applyHold(by: number, m: GameMsgOf<'hold'>): void {
    if (!this.match?.canHurt(by, m.victim) || !Array.isArray(m.at) || m.at.length !== 3 || !m.at.every(Number.isFinite)) return;
    if (m.victim === this.slot) this.w.held({ x: m.at[0], y: m.at[1], z: m.at[2] });
    else this.s.sendTo(m.victim, { ...m, by }, 'u');
  }

  /** This player carries or threw the Pit's frog `i`, now at `at`: the others see it there (~15 a second). */
  frog(i: number, at: Pt): void {
    const now = this.w.now();
    if (now - (this.frogSent.get(i) ?? -Infinity) < 66) return;
    this.frogSent.set(i, now);
    const m: GameMsgOf<'frog'> = { t: 'frog', i, at: v3(at) };
    if (!okFrog(m)) return;
    this.s.send(m, 'u');
  }
  private readonly frogSent = new Map<number, number>();

  fling(e: Enemy, v: Pt): void {
    if (e.rival < 0) return;
    const m: GameMsgOf<'fling'> = { t: 'fling', victim: e.rival, v: v3(v), by: this.slot };
    if (this.role === 'host') this.applyFling(0, m); else this.s.sendTo(0, m);
  }

  // ---- outgoing, the game's ----
  breakAt(m: GameMsgOf<'break'>): void { this.s.send(m); }
  dig(m: GameMsgOf<'dig'>): void { this.s.send(m); }
  /** A house came down or went back up here: the host's word goes to everyone (a guest's is its own business). */
  houseState(k: string, st: 'rubble' | 'intact'): void { if (this.role === 'host') this.s.send({ t: 'bstate', k, st }); }

  /** Something here everyone must see too (Adventures, the castle hall): sent to all, kept by the host for late joiners. */
  worldEvent(k: string, st: string, at?: number[], zone?: string | null): void {
    if (this.s.phase !== 'playing') return;
    const m: GameMsgOf<'wev'> = { t: 'wev', k, st };
    if (at) m.at = at.map(r2);
    if (zone !== undefined) m.zone = zone;
    this.s.send(m);
    if (this.role === 'host') this.keepWev(m, this.slot);
  }

  /** Host: a world event on behalf of `by` (who left): to everyone, here too, and kept. */
  private relayWev(m: GameMsgOf<'wev'>, by: number): void {
    this.s.send({ ...m, by });
    this.keepWev(m, by);
    this.w.worldEvent(m.k, m.st, m.at, m.zone ?? null, by);
  }

  private keepWev(m: GameMsgOf<'wev'>, by: number): void {
    if (typeof m.k !== 'string' || typeof m.st !== 'string' || m.k.length > 32 || m.st.length > 32) return;
    // (A late joiner needs Yung Lune's empty throne while he fights, never the end of a fight they missed: a replayed
    // 'beaten' paid them his purse. Seated again is how every world starts: nothing to keep.)
    // (A guest asking for the fight changes nothing kept: the host answers with 'up'. Nor does the host's answer to a
    // knock on a door that is quiet, 'quiet': its seconds are stale the moment they are said.)
    if (m.st === 'challenge' || m.st === 'quiet') return;
    // (Sir Bonesworth broken once has lost his crown for good: a late joiner hears that, never the fight. Review of v15.5.)
    if (m.k === 'keeper' && (m.st === 'beaten' || m.st === 'lost' || this.wevs.get('keeper')?.st === 'lost')) { this.wevs.set('keeper', { st: 'lost', at: undefined, zone: m.zone, by }); return; }
    if ((m.k === 'lune' || m.k === 'keeper') && m.st !== 'up') { this.wevs.delete(m.k); return; }
    // The infect scene is its start and what became of each biter since: a late joiner rebuilds it from all of them, in
    // that order (the last word alone, a 'down', is nothing to a screen with no scene). Each biter's word is kept
    // beside the start under a key of its own (`k`: the event's), the thanks for a save never (none for a rescue they
    // missed), and a new start or the end forgets them: an old scene is never replayed.
    if (m.k === 'typo-infect') {
      if (m.st === 'saved') return;
      if (m.st === 'down' || m.st === 'provoked') {
        const i: unknown = Array.isArray(m.at) ? m.at[0] : undefined;
        if (this.wevs.get(m.k)?.st === 'start' && (i === 0 || i === 1 || i === 2)) this.wevs.set(`${m.k}/${i}`, { k: m.k, st: m.st, at: m.at, zone: m.zone, by });
        return;
      }
      for (let i = 0; i < 3; i++) this.wevs.delete(`${m.k}/${i}`);
    }
    // (A memory won before someone joined reaches them quietly: a late joiner never sits through old flashbacks. v15)
    this.wevs.set(m.k, { st: m.k.startsWith('mem-') ? 'had' : m.st, at: m.at, zone: m.zone, by });
  }
  lifted(k: string): void { this.s.send({ t: 'lift', k }); }
  landed(k: string, at: Pt): void { this.s.send({ t: 'land', k, at: v3(at) }); }
  say(text: string): void { const t = text.slice(0, 80); this.s.send({ t: 'chat', text: t }); this.w.chat(this.slot, t); }
  ping(at: Pt, kind: 'go' | 'enemy' | 'loot'): void { this.s.send({ t: 'mark', at: v3(at), kind }); this.w.mark(this.slot, at, kind); }
  voteAgain(): void {
    if (this.matchState?.phase !== 'over') return;
    if (this.role === 'host') { this.again.add(0); this.checkAgain(); } else this.s.sendTo(0, { t: 'again', yes: 1 });
  }

  /** The host's remote players as the mobs' allies: a blow on one goes to that player's game. */
  allies(): Array<{ pos: Pt; hp: number; slot: number; hurt(n: number): boolean; blow(atk: number, el: Element | null, by: string, from: { x: number; z: number }): boolean; seize?(e: Enemy, phase: number): void }> {
    if (this.role !== 'host' || this.versus || this.s.phase !== 'playing') return [];
    const out = [];
    for (const m of this.s.members) {
      if (m.slot === 0) continue;
      const pose = this.poses.get(m.slot);
      const at = this.w.remoteAt(m.slot);
      if (!pose || !at || pose.fl & (POSE.DOWN | POSE.DEAD | POSE.SPECTATE)) continue;
      const slot = m.slot;
      out.push({
        pos: at, hp: pose.hp,
        hurt: () => false,
        blow: (atk: number, el: Element | null, by: string, from: { x: number; z: number }) => {
          const dx = at.x - from.x, dz = at.z - from.z, l = Math.hypot(dx, dz) || 1;
          this.s.sendTo(slot, { t: 'hurt', atk: Math.round(atk), el, by, kb: [r2(dx / l), r2(dz / l)] });
          return true;
        },
        slot,
        seize: (e: Enemy, phase: number) => this.s.sendTo(slot, { t: 'grabbed', by: e.netId, ph: phase }),
      });
    }
    return out;
  }

  /** Host: lets a guest go from its boss's grip (a friend's rescue, the boss gone). */
  unseize(slot: number): void {
    if (this.role === 'host') this.s.sendTo(slot, { t: 'grabbed', by: -1, ph: 0 });
  }

  // ---- incoming ----
  private receive(from: number, m: GameMsg): void {
    if (!m || typeof m !== 'object') return;
    switch (m.t) {
      case 'pose':
        if (from === this.slot) return;
        this.poses.set(from, m);
        this.w.remotePose(from, m);
        break;
      case 'mobs':
        if (from !== 0 || this.role === 'host') return;
        for (const t of m.m) {
          const s = unpackMob(t);
          let b = this.mobBufs.get(s.id);
          if (!b) { b = { buf: new SnapBuffer<MobSnap>(), lost: 0 }; this.mobBufs.set(s.id, b); }
          b.buf.push(m.ts, { x: s.x, y: s.y, z: s.z, yaw: s.yaw, data: s });
        }
        break;
      case 'cast': this.w.remoteCast(from, m); break;
      case 'shot': this.w.remoteShot(m); break;
      case 'break': this.w.remoteBreak(m); break;
      case 'dig': this.w.remoteDig(m); break;
      case 'board':
        this.w.boardIn(Array.isArray(m.l) ? m.l.slice(0, 60) : []);
        if (m.ask) this.s.sendTo(from, { t: 'board', l: this.w.boardOut() });
        break;
      case 'scale': {
        const n = Math.max(1, Math.min(8, Math.round(Number(m.n) || 1)));
        if (from === 0 && this.role !== 'host') this.w.setCoopScale((boss) => coopHpScale(n, boss));
        break;
      }
      case 'bstate': if (from === 0 && this.role !== 'host') this.w.remoteState(m.k, m.st); break;
      case 'wev': {
        const by = from === 0 && typeof m.by === 'number' ? m.by : from;
        if (by === this.slot) break;
        if (this.role === 'host') this.keepWev(m, by);
        const at = Array.isArray(m.at) && m.at.length <= 4 && m.at.every((v) => typeof v === 'number' && Number.isFinite(v)) ? m.at : undefined;
        this.w.worldEvent(String(m.k), String(m.st), at, typeof m.zone === 'string' ? m.zone : null, by);
        break;
      }
      case 'lift': this.w.remoteLift(m.k, from); break;
      case 'bset': if (from === 0 && this.role !== 'host' && Array.isArray(m.k)) this.w.reconcile(m.k.slice(0, 2000).map(String)); break;
      case 'land': this.w.remoteLand(m.k, { x: m.at[0], y: m.at[1], z: m.at[2] }); break;
      case 'hit': {
        if (this.role !== 'host') return;
        const e = this.w.enemyByNet(m.id);
        if (e) this.w.netHit(e, m.dmg, { x: m.dir[0], z: m.dir[1] }, m.kb, (m.el as Element) ?? null, !!m.heavy, !!m.crit, from, { x: m.at[0], y: m.at[1], z: m.at[2] });
        break;
      }
      case 'loot': {
        if (this.role === 'host' || from !== 0 || !Array.isArray(m.p)) return;
        const v3ok = (a: unknown): a is V3 => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x));
        this.w.netLoot(m.p.slice(0, 96).filter((q) => q && typeof q.id === 'number' && Number.isFinite(q.id) && v3ok(q.at) && v3ok(q.v)));
        break;
      }
      case 'take':
        if (this.role !== 'host' || typeof m.id !== 'number') return;
        // First grab wins: the host gives it to whoever asked while it still lay there, and tells everyone.
        if (this.w.lootAsked(m.id, from)) this.s.send({ t: 'taken', id: m.id, by: from });
        // Not here any more (taken, gone, or from before this host): off the asker's screen too, or it flickered back
        // after each ask for good (the review of 2026-11-21).
        else this.s.sendTo(from, { t: 'taken', id: m.id, by: -1 });
        break;
      case 'boats':
        if (this.role === 'host' || from !== 0 || !Array.isArray(m.s) || m.s.length > 8 || !m.s.every((v) => typeof v === 'number' && Number.isFinite(v))) return;
        this.w.followBoats(m.s);
        break;
      case 'taken':
        if (this.role === 'host' || from !== 0 || typeof m.id !== 'number') return;
        this.w.lootTaken(m.id, m.by === this.slot);
        break;
      case 'kill': {
        if (this.role === 'host' || from !== 0) return;
        const e = this.w.enemyByNet(m.id);
        if (e) this.w.netKilled(e, m.near.includes(this.slot), m.by);
        if (m.by === this.slot) this.w.hitmark(true);
        if (m.boss) this.w.toast(`${m.by >= 0 ? this.name(m.by) : 'The party'} felled the ${m.kind}`, 0xffd060);
        break;
      }
      case 'spawn':
        if (this.role === 'host' || from !== 0) return;
        this.w.netSpawn(m.id, m.kind, m.at[0], m.at[2], m.yaw, !!m.summoned, !!m.run);
        break;
      case 'despawn': {
        if (this.role === 'host' || from !== 0) return;
        const e = this.w.enemyByNet(m.id);
        if (e) this.w.despawn(e);
        this.mobBufs.delete(m.id);
        break;
      }
      case 'hurt':
        if (from !== 0) return;
        this.w.hurt(m.atk, (m.el as Element) ?? null, m.by, m.kb ? { x: m.kb[0], z: m.kb[1] } : undefined);
        break;
      case 'pvp':
        if (this.role === 'host') this.resolvePvp(from, m);
        else if (from === 0 && m.victim === this.slot) this.takePvp(m);
        break;
      case 'pvpack':
        if (from === 0 && this.role !== 'host') this.w.pvpLanded(m.victim, m.dmg, !!m.shield, !!m.dodge);
        break;
      case 'mhold': case 'mfling': {
        if (this.role !== 'host' || from === 0 || !okV3(m.at) || (m.t === 'mfling' && !okV3(m.v))) return;
        const e = this.w.enemyByNet(m.id);
        if (!e || !e.alive || e.def.boss) return;
        e.pos.x = m.at[0]; e.pos.y = m.at[1]; e.pos.z = m.at[2];
        if (m.t === 'mhold') { e.held = true; this.guestHeld.set(e, this.w.now()); }
        else { this.guestHeld.delete(e); e.held = false; this.w.throwMob(e, { x: m.v[0], y: m.v[1], z: m.v[2] }); }
        break;
      }
      case 'frog':
        if (okFrog(m)) this.w.frogAt?.(m.i, { x: m.at[0], y: m.at[1], z: m.at[2] });
        break;
      case 'hold':
        if (this.role === 'host') this.applyHold(from, m);
        else if (from === 0 && m.victim === this.slot && Array.isArray(m.at) && m.at.length === 3 && m.at.every(Number.isFinite)) this.w.held({ x: m.at[0], y: m.at[1], z: m.at[2] });
        break;
      case 'grabbed':
        if (from !== 0 || this.role === 'host' || typeof m.by !== 'number') return;
        if (m.by < 0) this.w.seized?.(null);
        else { const e = this.w.enemyByNet(m.by); if (e && e.alive) this.w.seized?.(e, Math.min(3, Math.max(1, m.ph | 0))); }
        break;
      case 'fling':
        if (this.role === 'host') this.applyFling(from, m);
        else if (from === 0 && m.victim === this.slot) {
          this.lastHit = { by: m.by ?? -1, spell: 'a throw', at: this.w.now() };
          this.w.held(null);
          this.w.fling({ x: m.v[0], y: m.v[1], z: m.v[2] });
        }
        break;
      case 'down':
        if (this.role === 'host') this.died(m);
        else this.w.feed(m.by, m.spell, m.slot);
        break;
      case 'downed':
        if (m.on) this.markDown(m.slot); else this.downed.delete(m.slot);
        if (m.on) this.w.toast(`${this.name(m.slot)} is down! Hold Q next to them`, 0xff8a8a);
        break;
      case 'revive': this.revived(from, m); break;
      case 'place':
        if (from !== 0) return;
        // (Its height found here, on its own ground: the host sends none. Review 2026-11-22: guests respawned at y 0.)
        this.getUp(m.share, false, { x: m.at[0], y: NaN, z: m.at[2] }, m.yaw);
        break;
      case 'match':
        if (from !== 0 || this.role === 'host') return;
        this.matchState = m.s as MatchState;
        this.w.matchChanged(this.matchState);
        break;
      case 'call':
        if (from !== 0) return;
        this.w.call({ text: m.text, voice: m.voice, slot: m.slot, big: !!m.big });
        break;
      case 'again':
        if (this.role !== 'host' || this.matchState?.phase !== 'over') return;
        if (m.yes) this.again.add(from); else this.again.delete(from);
        this.checkAgain();
        break;
      case 'mark': this.w.mark(from, { x: m.at[0], y: m.at[1], z: m.at[2] }, m.kind); break;
      case 'chat': this.w.chat(from, String(m.text).slice(0, 80)); break;
      default: break;
    }
  }

  /** Host: player `by` says they hit player `m.victim`. */
  private resolvePvp(by: number, m: GameMsgOf<'pvp'>): void {
    const match = this.match;
    if (!match) return;
    if (!match.canHurt(by, m.victim)) {
      // (The attacker learns a shield took it: they see "SHIELD", not a number that did nothing.)
      const v = match.s.p[m.victim];
      if (match.s.phase === 'live' && v?.alive && v.shield > 0) this.ack(by, { t: 'pvpack', victim: m.victim, dmg: 0, shield: 1 });
      return;
    }
    // The host's word is final (the victim takes whatever comes): only a roll's own frames slip a blow.
    if (this.rolling(m.victim)) { this.ack(by, { t: 'pvpack', victim: m.victim, dmg: 0, dodge: 1 }); return; }
    const victimMax = this.maxOf(m.victim);
    const dog = underdog(Object.fromEntries(Object.entries(match.s.p).filter(([, p]) => p.present).map(([k, p]) => [k, p.score])));
    const dmg = Math.round(pvpDamage(m.dmg, victimMax, m.spell) * (dog === by ? 1.1 : 1));
    match.damage(by, m.victim, dmg, { fire: isFire(m.spell, m.el) });
    const out: GameMsgOf<'pvp'> = { ...m, dmg, by };
    if (m.victim === this.slot) this.takePvp(out);
    else this.s.sendTo(m.victim, out);
    this.ack(by, { t: 'pvpack', victim: m.victim, dmg });
  }

  /** Whether `slot` is inside a roll's own frames now, or a burst's guarded opening (their pose's dodge clock, aged by how old the pose is). */
  private rolling(slot: number): boolean {
    const p = slot === this.slot ? this.w.pose() : this.poses.get(slot);
    if (!p) return false;
    if ((p.gr ?? 0) & GEAR.GUARD) return true;
    if (p.dg === undefined) return false;
    const age = slot === this.slot ? 0 : Math.max(0, (this.w.now() - (p as PoseMsg).ts) / 1000);
    return p.dg + age < PVP.roll;
  }

  private ack(to: number, m: GameMsgOf<'pvpack'>): void {
    if (to === this.slot) this.w.pvpLanded(m.victim, m.dmg, !!m.shield, !!m.dodge);
    else this.s.sendTo(to, m);
  }

  private takePvp(m: GameMsgOf<'pvp'>): void {
    const by = m.by ?? -1;
    if (this.w.pvpHurt(m.dmg, { x: m.dir[0], z: m.dir[1] }, m.kb, this.name(by))) this.lastHit = { by, spell: m.spell, at: this.w.now() };
  }

  private applyFling(by: number, m: GameMsgOf<'fling'>): void {
    if (!this.match?.canHurt(by, m.victim)) return;
    const speed = Math.hypot(m.v[0], m.v[2]);
    this.match.stat(by, 'longestThrow', Math.round(speed * 1.2));
    const out: GameMsgOf<'fling'> = { ...m, by };
    if (m.victim === this.slot) { this.lastHit = { by, spell: 'a throw', at: this.w.now() }; this.w.held(null); this.w.fling({ x: m.v[0], y: m.v[1], z: m.v[2] }); }
    else this.s.sendTo(m.victim, out);
  }

  /** Host: a player died (PvP). */
  private died(m: GameMsgOf<'down'>): void {
    const match = this.match;
    // (Already out this round, a refresher put back down: no second line in the feed.)
    if (match && match.s.phase === 'live' && match.s.p[m.slot] && !match.s.p[m.slot].alive) return;
    this.w.feed(m.by, m.spell, m.slot);
    if (!match) return;
    const wasLive = match.s.phase === 'live';
    match.kill(m.slot, m.by, m.spell);
    if (!wasLive) return;
    if (this.mode === 'ffa') {
      const calls = this.streaks.kill(m.by, m.slot, match.s.clock);
      for (const c of calls) this.broadcastCall(calloutMsg(c, this.name(c.slot)));
      // (Ending a bounty: the bonus point it promised, review 2026-11-22.)
      if (m.by >= 0) match.stat(m.by, 'bonus', this.streaks.bonus(calls));
    } else {
      const calls = this.streaks.kill(m.by, m.slot, match.s.clock).filter((c) => c.id !== 'spree' && c.id !== 'rampage');
      for (const c of calls) this.broadcastCall(calloutMsg(c, this.name(c.slot)));
      if (m.by >= 0) match.stat(m.by, 'bonus', this.streaks.bonus(calls));
      const v = match.s.p[m.slot];
      if (v?.down) { this.markDown(m.slot); this.s.send({ t: 'downed', slot: m.slot, on: 1 }); }
    }
    const killer = match.s.p[m.by];
    const victimHp = m.by === this.slot ? this.w.pose().hp : this.poses.get(m.by)?.hp ?? Infinity;
    const killerMax = m.by >= 0 ? this.maxOf(m.by) : 1;
    if (killer && victimHp / killerMax < 0.05) match.stat(m.by, 'closeCall', 1);
    this.shareMatch();
  }

  private broadcastCall(c: { text: string; voice?: string; slot?: number; big?: boolean }): void {
    this.s.send({ t: 'call', text: c.text, ...(c.voice ? { voice: c.voice } : {}), ...(c.slot !== undefined ? { slot: c.slot } : {}), ...(c.big ? { big: 1 as const } : {}) });
    this.w.call(c);
  }

  /** Host: puts `slot` at its spawn (the arena's farthest from its enemies). */
  private place(slot: number, share: number): void {
    if (!this.match) return;
    const a = this.arenaDef;
    const at = new Map<number, { x: number; z: number }>();
    const now = this.w.now();
    for (const m of this.s.members) {
      // (Where they were just sent counts, not where their last pose says: the 4-player playtest of 2026-11-22 had
      // three guests started on one spot, each placed away from the others' old places in the world.)
      const sent = this.placed.get(m.slot);
      const p = sent && now - sent.t < 3000 ? sent : m.slot === this.slot ? this.w.pose() : this.w.remoteAt(m.slot);
      if (p && m.slot !== slot) at.set(m.slot, p);
    }
    const sp = this.match.spawnFor(slot, a.spawns, at);
    this.placed.set(slot, { x: sp.x, z: sp.z, t: now });
    const yaw = Math.atan2(a.x - sp.x, a.z - sp.z);
    // (Everyone hears they are up, whoever they are.)
    this.downed.delete(slot);
    this.s.send({ t: 'downed', slot, on: 0 });
    if (slot === this.slot) this.getUp(share, false, { x: sp.x, y: NaN, z: sp.z }, yaw);
    else this.s.sendTo(slot, { t: 'place', at: [r2(sp.x), 0, r2(sp.z)], yaw: r2(yaw), share });
  }

  private getUp(share: number, nearHost: boolean, at?: Pt, yaw?: number): void {
    if (this.downFor !== null || this.downed.has(this.slot)) this.s.send({ t: 'downed', slot: this.slot, on: 0 });
    this.downFor = null;
    this.downed.delete(this.slot);
    if (nearHost && this.role !== 'host') {
      const h = this.w.remoteAt(0);
      this.w.respawn(share, h ? { x: h.x + 1.5, y: NaN, z: h.z + 1.5 } : undefined);
    } else this.w.respawn(share, at && Number.isNaN(at.y) ? { x: at.x, y: NaN, z: at.z } : at, yaw);
  }

  // ---- revives ----
  /** Set each step: the local player holds the revive key (Q) next to a downed friend. */
  holdingRevive = false;

  private reviveStep(dt: number): void {
    if (!this.holdingRevive || this.w.heroDown() || !this.downed.size) { if (this.reviveOf >= 0) this.w.reviving(null, 0); this.reviveOf = -1; this.reviveT = 0; return; }
    const me = this.w.pose();
    let best = -1, bd = REVIVE_RANGE;
    for (const slot of this.downed) {
      if (slot === this.slot) continue;
      if (this.mode === 'duo' && this.s.member(slot)?.team !== this.s.me?.team) continue;
      const at = this.w.remoteAt(slot);
      const d = at ? Math.hypot(at.x - me.x, at.z - me.z) : Infinity;
      if (d < bd) { bd = d; best = slot; }
    }
    if (best !== this.reviveOf) { this.reviveOf = best; this.reviveT = 0; }
    if (best < 0) { this.w.reviving(null, 0); return; }
    this.reviveT += dt;
    this.w.reviving(best, Math.min(1, this.reviveT / REVIVE_HOLD));
    if (this.reviveT >= REVIVE_HOLD) {
      const m: GameMsgOf<'revive'> = { t: 'revive', slot: best, by: this.slot };
      this.reviveOf = -1; this.reviveT = 0;
      // (2v2: the host checks the rules first, then tells everyone; co-op: straight to everyone.)
      if (this.mode === 'duo') { if (this.role === 'host') this.revived(this.slot, m); else this.s.sendTo(0, m); }
      else { this.s.send(m); this.revived(this.slot, m); }
    }
  }

  /** This player's own hired soldier got them up (co-op): up here, and off everyone's down list. */
  reviveSelf(by: string): void {
    if (this.versus || !this.w.heroDown()) return;
    this.s.send({ t: 'revive', slot: this.slot, by: this.slot });
    this.getUp(0.35, false);
    this.w.call({ text: `${by.slice(0, 24)} picked you up`, big: false });
  }

  private revived(from: number, m: GameMsgOf<'revive'>): void {
    if (this.mode === 'duo') {
      if (this.role === 'host') {
        if (!this.match?.canRevive(m.by, m.slot)) return;
        this.match.revive(m.slot, m.by);
        this.s.send(m);
        this.shareMatch();
      } else if (from !== 0) return;
    }
    this.downed.delete(m.slot);
    // (Only if still down: a second, late revive must not knock an up player to 40%. Review 2026-11-22.)
    if (m.slot === this.slot && this.w.heroDown()) { this.getUp(0.4, false); this.w.call({ text: `${this.name(m.by)} picked you up`, big: false }); }
    else if (m.slot !== this.slot) this.w.toast(m.by === m.slot ? `${this.name(m.slot)} is back up` : `${this.name(m.by)} revived ${this.name(m.slot)}`, 0x7dff6a);
  }

  // ---- the storm wall ----
  private storm(dt: number, ms: MatchState): void {
    if (ms.phase !== 'live' || this.w.heroDown()) { this.stormT = 0; return; }
    const a = this.arenaDef, p = this.w.pose();
    const d = Math.hypot(p.x - a.x, p.z - a.z);
    if (d <= stormRadius(ms, a.r)) { this.stormT = 0; return; }
    this.stormT += dt;
    if (this.stormT < STORM_EVERY) return;
    this.stormT = 0;
    const inward = { x: (a.x - p.x) / d, z: (a.z - p.z) / d };
    this.w.pvpHurt(Math.max(1, Math.round(p.max * PVP.storm * STORM_EVERY)), inward, 3, 'The storm');
  }

  // ---- roster ----
  private joined(slot: number, again = false): void {
    const m = this.s.member(slot);
    this.w.toast(`${m?.name ?? 'A friend'} joined`, m?.color);
    // (Boards swap on meeting: the leaderboard spreads player to player.)
    this.s.sendTo(slot, { t: 'board', l: this.w.boardOut(), ask: 1 });
    // (A late joiner learns which houses are down: what blocks them is what blocks everyone.)
    if (this.role === 'host') for (const k of this.w.brokenKeys()) this.s.sendTo(slot, { t: 'bstate', k, st: 'rubble' });
    if (this.role === 'host') for (const [k, e] of this.wevs) if (e.by !== slot) this.s.sendTo(slot, { t: 'wev', k: e.k ?? k, st: e.st, at: e.at, zone: e.zone, by: e.by });
    if (this.role === 'host' && this.s.phase === 'playing') {
      // (Back from a refresh: still in the match as they were, put back at a spawn if alive. Review 2026-11-22.)
      if (this.versus && this.match && again && this.match.s.p[slot]) {
        const p = this.match.s.p[slot];
        const share = this.rejoinShare.get(slot) ?? 1;
        this.rejoinShare.delete(slot);
        if (p.alive && !p.down) this.place(slot, share);
        // (Dead or bleeding out this round: still so on the new tab, not a fresh hero. Review 2026-11-22.)
        else if (this.match.s.phase === 'live') this.s.sendTo(slot, { t: 'pvp', victim: slot, dmg: 1e6, kb: 0, dir: [0, 0], spell: 'the fall', by: -1 });
        this.shareMatch();
      }
      else if (this.versus && this.match) { this.match.join(slot, m?.team ?? 0); this.place(slot, 1); this.shareMatch(); }
      // (Co-op: the mobs that came since the world began, then the scale their health is measured against.)
      else { this.tellSpawns(slot); this.rescale(); }
    }
  }

  private left(slot: number, again = false): void {
    if (!again) this.w.toast(`${this.name(slot)} left`, 0x8899cc);
    this.w.remoteGone(slot);
    const last = this.poses.get(slot);
    if (again && last && last.max > 0) this.rejoinShare.set(slot, Math.max(0.05, Math.min(1, last.hp / last.max)));
    this.poses.delete(slot);
    this.downed.delete(slot);
    this.again.delete(slot);
    if (this.role === 'host') {
      // (What they had leaves with them: Croak out where they last stood.)
      const croak = this.wevs.get('croak');
      if (croak?.by === slot && croak.st === 'bagged') {
        const p = last;
        if (p) this.relayWev({ t: 'wev', k: 'croak', st: 'out', at: [r2(p.x), r2(p.y), r2(p.z), 0], zone: p.zone === 'island' ? null : p.zone }, slot);
      }
      // (A refresh is no leaving: the match keeps them, joined() puts them back.)
      if (this.match) { if (!again) { this.match.leave(slot); this.shareMatch(); } }
      else this.rescale();
    }
  }

  private rescale(): void {
    const n = this.s.members.length;
    this.w.setCoopScale((boss) => coopHpScale(n, boss));
    // (Guests measure their bars against it: mob health arrives already scaled.)
    this.s.send({ t: 'scale', n });
  }

  private checkAgain(): void {
    if (this.again.size * 2 > this.s.members.length) {
      this.again.clear();
      const next = this.s.arena();
      this.s.toLobby();
      // (The lobby keeps everyone's slot; the host starts straight away with the same mode.)
      for (const m of this.s.members) m.ready = true;
      void next;
      this.s.start();
    }
  }

  private maxOf(slot: number): number {
    return slot === this.slot ? this.w.pose().max : this.poses.get(slot)?.max ?? 1000;
  }
}

const r2 = (v: number): number => Math.round(v * 100) / 100;
const v3 = (p: Pt): V3 => [r2(p.x), r2(p.y), r2(p.z)];

function lostMask(lost: Set<string> | Iterable<string>): number {
  let b = 0;
  const parts = ['head', 'leftArm', 'rightArm', 'leftHand', 'rightHand', 'leftLeg', 'rightLeg'];
  for (const p of lost) { const i = parts.indexOf(p); if (i >= 0) b |= 1 << i; }
  return b;
}

/** The host's word that mob `e` came (or, told again, is here): where it is now, called up or not, a runner or not. */
function spawnMsg(e: Enemy): GameMsgOf<'spawn'> {
  return { t: 'spawn', id: e.netId, kind: e.def.kind, at: [r2(e.pos.x), r2(e.pos.y), r2(e.pos.z)], yaw: r2(e.yaw), summoned: e.summoned ? 1 : 0, ...(e.def.runner ? { run: 1 as const } : {}) };
}

const FIRE = /fire|flame|meteor|burn|inferno|blaze|ember|sun/;
const isFire = (spell: string, el: string | null | undefined): boolean => FIRE.test(spell) || el === 'blood';

function calloutMsg(c: Callout, name: string): { text: string; voice?: string; slot?: number; big?: boolean } {
  return { text: c.id === 'shutdown' || c.id === 'revenge' ? `${c.text}! · ${name}` : `${c.text} · ${name}`, voice: c.voice, slot: c.slot, big: c.big };
}

export { INTERP_DELAY };
