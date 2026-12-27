/**
 * Multiplayer in the running game: the lobby flow (host a room, join by code or ?room= link, leave), and the NetWorld
 * the session's NetGame acts through (the real controller, combat, world, HUD). main.ts makes one and calls
 * `update` each fixed step and `render` each frame; everything else hangs off the NetHud's buttons.
 */
import { Vector3, type PerspectiveCamera, type Scene, type Object3D } from 'three';
import type { CombatSystem } from '../combat/CombatSystem';
import type { Element } from '../combat/Elements';
import type { Enemy } from '../combat/Enemy';
import { validDrop, type SharedPickup } from '../combat/Loot';
import type { ControllerState } from '../player/CharacterController';
import type { Game } from '../core/Game';
import type { Hud } from '../ui/Hud';
import type { Audio } from '../audio/Audio';
import { NetHud, type BoardRow } from '../ui/NetHud';
import { ROSTER } from '../characters/roster';
import { ARENAS, type Arena } from '../data/arenas';
import { REALMS } from '../data/world';
import { voiceUrl } from '../data/voices';
import { ArenaRank } from './ArenaRank';
import { NetGame, REVIVE_RANGE, type LocalPose, type NetWorld } from './NetGame';
import { coopHpScale } from './Scaling';
import { downedSelf, helpPing, helpPrompt } from './HelpSign';
import { claimsRoom, heirOf, MIGRATE_FOR, retryDelay } from './Migration';
import { tabId } from './TabId';
import { PeerTransport } from './PeerTransport';
import { GEAR, MODE_NAMES, NET_VERSION, POSE, type ArenaId, SLOT_COLORS, TEAM_COLORS, TEAM_NAMES, type GameMsgOf, type PoseMsg } from './Protocol';
import { RemotePlayer } from './RemotePlayers';
import { PVP } from './PvpTuning';
import { codeFromSearch, codeFromText, inviteUrl, makeCode, peerIdFor } from './RoomCode';
import { Board } from './Board';
import { copyText } from '../ui/copyText';
import { Session, type EndReason } from './Session';
import { LoopbackHub, type Transport } from './Transport';
import { Match, ROUND_TIME, stormRadius, type MatchState } from './Match';
import { Victory } from './Victory';
import { impactDue, type ImpactMark } from './ImpactPace';

type Pt = { x: number; y: number; z: number };
type BlowKind = Parameters<MpDeps['breakables']['damageAt']>[4];

export interface MpDeps {
  scene: Scene;
  camera: PerspectiveCamera;
  game: Game;
  hud: Hud;
  audio: Audio;
  combat: CombatSystem;
  controller: ControllerState;
  heightAt(x: number, z: number, y?: number): number;
  adopt(zone: string | null, o: Object3D): void;
  /** Another player's Cleave (CleaveSystem.remote). */
  onCleave?: (code: string) => void;
  breakables: {
    damageAt(x: number, y: number, z: number, r: number, kind: never): number;
    impact(x: number, y: number, z: number, r: number, dx?: number, dz?: number): unknown;
    tear(x: number, z: number, r: number, count: number): number;
    // (A session: the same broken world everywhere; Breakables.shared.)
    shared(on: boolean, followHost?: boolean): void;
    keyOf(b: never): string;
    setState(key: string, state: 'rubble' | 'intact'): void;
    remoteLift(key: string, by?: number): void;
    reconcile(keys: string[]): void;
    releaseFrom(by?: number): void;
    remoteLand(key: string, x: number, y: number, z: number): void;
    entries: ReadonlyArray<{ state: string; home: string }>;
    onState?: (b: { state: string; home: string }) => void;
    onLift?: (b: { home: string }) => void;
    onLanded?: (b: { home: string }, x: number, y: number, z: number) => void;
    others: () => Array<{ x: number; z: number }>;
  };
  dig(x: number, z: number, r: number, depth: number, scorch?: 'burnt' | 'frozen'): void;
  teleport(x: number, y: number, z: number, yaw: number): void;
  /** The local hero's body state, as main.ts animates it. */
  rigPose(): Pick<PoseMsg, 'atk' | 'ak' | 'sp' | 'ad' | 'ch' | 'bu' | 'hu' | 'dg' | 'hold' | 'fk' | 'ld' | 'cr'>;
  heroIndex(): number;
  canSwitch(): boolean;
  /** Puts the local player on hero `i` (the lobby's pick; it stays for the whole game). */
  setHero(i: number): void;
  /** Opens the panel menus (the pause stays open over a running world online). */
  locked(): boolean;
  /** Loads the save now if it hasn't been (a match places you after it). */
  resume(): void;
  /** A PvP match starts (true) or ends: the game puts away what would get in the way (companions, guarded doors). */
  arenaOn?(on: boolean): void;
  /** Out of an arena-only realm (the Pit) to the last world spot (main.ts: lastOutside, else the spawn). */
  leaveArena(): void;
  /** What this hero has on (Protocol GEAR bits): the fungus walk, Croak in the sack, the crown, a ride. */
  gear(): number;
  /** Seconds left of this hero's dream (0: not dreaming). */
  dreamLeft(): number;
  /** The river boats' places along the river, and following the host's (co-op: one boat for two). */
  boats?(): number[];
  followBoats?(s: number[]): void;
  /** Where a friend riding along near (x, z) sits on this screen's carriage, or null (RemoteHost.rideSeat). */
  rideSeat(x: number, z: number): { x: number; y: number; z: number; yaw: number } | null;
  /** A fresh copy of what a friend's hero wears (null until its model has loaded). The fungus is the source model. */
  gearModel(kind: 'fungus' | 'sack' | 'crown'): Object3D | null;
  /** Marks a friend's body as one of the living in the text world; returns the call that takes the mark off. */
  living?(root: Object3D): () => void;
  /** The terrain under (x, z), without colliders (a friend's fungus grows from it). */
  groundAt(x: number, z: number): number;
  /** A friend's world event, applied here (Croak, the crown). */
  worldEvent(k: string, st: string, at: number[] | undefined, zone: string | null): void;
}


export class Multiplayer {
  readonly hud: NetHud;
  readonly rank = new ArenaRank(safeStorage());
  /** Everyone this player has played with (and everyone they had met): the leaderboard. */
  readonly ladder = new Board(safeStorage());
  session: Session | null = null;
  net: NetGame | null = null;
  private stage: 'home' | 'connecting' | 'lobby' = 'home';
  private code = '';
  private error = '';
  private name: string;
  private readonly remotes = new Map<number, RemotePlayer>();
  private frozenAt: Pt | null = null;
  /** Held in a rival's hand or mind (PvP): pinned there until thrown, or the holds stop coming (0.6 s). */
  private heldAt: Pt | null = null;
  private heldUntil = 0;
  private board = false;
  private hostTries = 0;
  private lastPhase = '';
  /** Thrown by another player: how fast (the landing hurts past 8 m/s). */
  private flingSpeed = 0;
  /** Co-op guests: H takes you to the host (every JOIN_EVERY seconds). */
  private joinIn = 0;
  /** The winner's moment, playing (then the podium). */
  private victory: { v: Victory; slot: number; ms: MatchState } | null = null;
  /** Dead in a round: whose fight the camera follows (Space for the next). */
  private watching = -1;
  /** The session's own clock while it lives (open → teardown). */
  private ticker: ReturnType<typeof setInterval> | undefined;

  /** The longest dream clock among co-op friends in the dream now (null: none): whoever follows them in wakes with them. */
  friendDreamLeft(): number | null {
    if (!this.net || this.net.versus) return null;
    let best = 0;
    for (const r of this.remotes.values()) if (r.last && r.zoneId === 'dream' && (r.last.dl ?? 0) > best) best = r.last.dl ?? 0;
    return best > 0 ? best : null;
  }

  /** Where each co-op friend is now (none: solo or versus): a friend in a boss ring raises the boss too. */
  friendsAt(): Array<{ x: number; z: number }> {
    const out: Array<{ x: number; z: number }> = [];
    if (!this.net || this.net.versus) return out;
    for (const r of this.remotes.values()) if (r.last) out.push(r.at);
    return out;
  }

  /** Every co-op friend's place and whether they are down (none: solo or versus): the typo wave counts who is left standing in its realm. */
  friendsUp(): Array<{ x: number; z: number; down: boolean }> {
    const out: Array<{ x: number; z: number; down: boolean }> = [];
    if (!this.net || this.net.versus) return out;
    for (const r of this.remotes.values()) if (r.last) out.push({ x: r.at.x, z: r.at.z, down: (r.last.fl & (POSE.DOWN | POSE.DEAD)) !== 0 });
    return out;
  }

  /** The co-op friend driving the carriage now (the lowest slot if two are), at their seat on its bench, or null. */
  cartDriver(): { slot: number; x: number; y: number; z: number; yaw: number } | null {
    if (!this.net || this.net.versus) return null;
    let best: { slot: number; x: number; y: number; z: number; yaw: number } | null = null;
    for (const [slot, r] of this.remotes) {
      if (!r.last || !((r.last.gr ?? 0) & GEAR.CART) || (best && best.slot < slot)) continue;
      best = { slot, x: r.at.x, y: r.at.y, z: r.at.z, yaw: r.at.yaw };
    }
    return best;
  }

  /** This player's slot in the room (-1: none). */
  get slot(): number { return this.session?.slot ?? -1; }

  /** A co-op guest: the host raises the bosses, and theirs come to this screen over the wire. */
  get coopGuest(): boolean { return !!this.net && !this.net.versus && this.net.role === 'guest'; }

  /** The host's clock in seconds (this machine's own when it hosts or plays alone): what a scene every screen plays is timed by. */
  hostSeconds(): number {
    const ms = performance.now();
    return (this.session && this.net && this.net.role !== 'host' ? this.session.clock.hostNow(ms) : ms) / 1000;
  }

  /** Something here every co-op friend must see (Croak into the sack or out of it, the crown taken or given back). */
  worldEvent(k: string, st: string, at?: number[], zone?: string | null): void {
    if (this.net && !this.net.versus) this.net.worldEvent(k, st, at, zone);
  }

  /** This tab in a room (a refresh comes back to its own slot; another tab is another player). */
  private readonly tab = tabId(
    typeof sessionStorage === 'undefined' ? null : (() => { try { return sessionStorage; } catch { return null; } })(),
    typeof window === 'undefined' ? undefined : (fn) => window.addEventListener('pagehide', fn),
  );

  private joinHost(): void {
    const n = this.net;
    if (!n || n.role === 'host' || n.versus || this.d.combat.isDown) return;
    if (this.joinIn > 0) { this.d.hud.announce(`Join host again in ${Math.ceil(this.joinIn)} s`, { seconds: 1.2 }); return; }
    const h = this.remotes.get(0);
    if (!h?.last) return;
    this.joinIn = JOIN_EVERY;
    const y = this.d.heightAt(h.at.x + 1.5, h.at.z + 1.5, h.at.y + 3);
    this.d.teleport(h.at.x + 1.5, y, h.at.z + 1.5, h.at.yaw);
  }
  private readonly aimV = new Vector3();
  private readonly tmp = new Vector3();
  /** Loopback bot guests (?mpbots=N): the real guest code path in this page. */
  private bots: Array<{ s: Session; n: NetGame; w: BotWorld; step(dt: number): void }> = [];
  private hub: LoopbackHub | null = null;

  constructor(private readonly d: MpDeps) {
    this.hud = new NetHud(d.camera);
    this.name = safeStorage()?.getItem('ginseng.net.name') || `Moth ${Math.floor(Math.random() * 900 + 100)}`;
    const h = this.hud;
    // A grab of a shared pickup (co-op): the host decides; a guest asks it (LootField.claim).
    d.combat.loot.ask = (id) => (this.net && !this.net.versus ? this.net.claimLoot(id) : true);
    h.onHost = (name) => this.host(name);
    h.onJoin = (code, name) => this.join(code, name);
    h.onLeave = () => this.leave();
    h.onStart = () => this.session?.start();
    h.onMode = (m) => this.session?.setMode(m);
    h.onArena = (a) => this.session?.setArena(a);
    h.onHero = (i) => this.session?.setHero(i);
    h.onTeam = (slot, t) => this.session?.setTeam(slot, t);
    h.onKick = (slot) => this.session?.kick(slot);
    h.onCopy = (what) => copyText(what === 'code' ? this.code : this.invite);
    h.onChat = (t) => this.net?.say(t);
    h.onRematch = () => this.net?.voteAgain();
    h.onToLobby = () => { this.session?.toLobby(); this.toLobby(); };
    h.onClose = () => { if (this.stage === 'home') this.error = ''; };
    h.onBack = () => { if (this.playing) this.d.resume(); };
    const room = codeFromSearch(location.search);
    if (room) { this.code = room; this.hud.openLobby(); }
  }

  /** The link a friend opens to join this room. */
  get invite(): string { return inviteUrl(location.href, this.code); }

  get online(): boolean { return !!this.session && this.session.phase !== 'ended'; }
  get playing(): boolean { return this.session?.phase === 'playing'; }
  /** In a PvP match now (pure combat: no portals, no F, no companions). */
  get versus(): boolean { return this.playing && !!this.net?.versus && !!this.d.combat.net; }
  /** Movement held (the 3-2-1). */
  get frozen(): boolean { return this.frozenAt !== null; }

  // ---- the lobby ----
  private host(name: string, code = makeCode()): void {
    this.setName(name);
    this.code = code;
    this.stage = 'connecting';
    this.error = '';
    const t = new PeerTransport({ listenAs: peerIdFor(code) });
    this.open(t, 'host');
  }

  private join(raw: string, name: string): void {
    this.setName(name);
    const code = codeFromText(raw);
    if (!code) { this.error = 'A room code is 5 letters'; return; }
    this.code = code;
    this.stage = 'connecting';
    this.error = '';
    this.open(new PeerTransport({ connectTo: peerIdFor(code) }), 'guest', peerIdFor(code));
  }

  private open(t: Transport, role: 'host' | 'guest', hostId?: string): void {
    const s = new Session({ transport: t, role, host: hostId, ver: NET_VERSION, me: { name: this.name, hero: this.d.heroIndex(), rank: this.rank.rank, id: this.tab }, now: () => performance.now() });
    this.session = s;
    // The session's pings and silence checks run off the game's step, which stands still in the lobby (paused, not yet
    // online): ticked here too, even in a background tab, or the host dropped every friend who waited 10 s in the
    // lobby the moment it pressed START (the review of 2026-11-21).
    clearInterval(this.ticker);
    this.ticker = setInterval(() => { if (this.session === s && s.phase !== 'ended') s.tick(); }, 400);
    const n = new NetGame(s, this.world());
    this.net = n;
    s.onChange(() => { if (s.phase === 'lobby') this.stage = 'lobby'; });
    if (role === 'host') this.stage = 'lobby';
    s.onStart((info) => {
      this.stage = 'lobby';
      this.d.resume();
      this.d.combat.net = n;
      this.d.combat.goOnline(n.role);
      this.d.game.online = true;
      this.shareWorld(role);
      this.d.game.background(true);
      n.begin(info);
      this.hud.closeLobby();
      this.hud.podium(null);
      if (this.migrating) { this.stopMigration(); this.d.hud.announce(`Back in room ${this.code}`, { seconds: 2.5 }); return; }
      this.d.hud.announce(MODE_NAMES[info.mode], { seconds: 2.5 });
      this.hud.toast(info.mode === 'coop' ? 'Enter chat · Z ping · Q (hold) revive a friend · H join the host' : 'Enter chat · Z ping · Tab scores · Q (hold) revive your teammate', 0x37f5ff);
    });
    s.onEnd((why) => this.ended(why, role));
  }

  private ended(why: EndReason, role: 'host' | 'guest'): void {
    // A room being carried over (Migration): the id still held by the server, no new host yet, a dropped try: again.
    if (this.migrating) {
      if (why === 'taken' || why === 'not-found' || why === 'network' || why === 'host-left') { this.teardown(); this.retryMigration(); return; }
      this.stopMigration();
    }
    // The host left a co-op room: the friend with the lowest slot keeps it under the same code, the others dial it
    // again (the playtest of 2026-11-21: nobody could get back in).
    if (why === 'host-left' && role === 'guest' && this.net?.mode === 'coop' && this.d.combat.net) { this.startMigration(); return; }
    // A taken room code: roll another (a couple of times).
    if (why === 'taken' && role === 'host' && this.hostTries++ < 3) { this.teardown(); this.host(this.name); return; }
    this.hostTries = 0;
    const was = this.playing || this.d.combat.net !== null;
    this.teardown();
    this.stage = 'home';
    this.error = why === 'left' ? '' : END_TEXT[why];
    if (was && why !== 'left') this.d.hud.announce(END_TEXT[why], { seconds: 4 });
    if (!was && why !== 'left') this.hud.openLobby();
  }

  // ---- host migration ----
  private migrating: { code: string; heir: boolean; since: number; tries: number; timer: ReturnType<typeof setTimeout> | null } | null = null;

  private startMigration(): void {
    const s = this.session!;
    const heir = heirOf(s.members) === s.slot;
    this.teardown();
    this.migrating = { code: this.code, heir, since: performance.now(), tries: 0, timer: null };
    this.d.hud.announce(heir ? 'The host left: the room is yours now' : 'The host left: getting back into the room', { seconds: 3 });
    this.attemptMigration();
  }

  private attemptMigration(): void {
    const m = this.migrating;
    if (!m) return;
    this.stage = 'connecting';
    const id = peerIdFor(m.code);
    if (claimsRoom(m.heir, m.tries)) {
      const t = new PeerTransport({ listenAs: id });
      this.open(t, 'host');
      // (Started as soon as the room's id is ours: the others come back in as late joiners.)
      t.onReady(() => { const s = this.session; if (this.migrating && s?.isHost && s.phase === 'lobby') { s.setMode('coop'); s.start(); } });
    } else this.open(new PeerTransport({ connectTo: id }), 'guest', id);
  }

  private retryMigration(): void {
    const m = this.migrating!;
    if (performance.now() - m.since > MIGRATE_FOR) {
      this.stopMigration();
      this.stage = 'home';
      this.error = 'Could not get back into the room';
      this.d.hud.announce('Could not get back into the room', { seconds: 4 });
      return;
    }
    m.timer = setTimeout(() => { m.timer = null; this.attemptMigration(); }, retryDelay(m.tries++));
  }

  private stopMigration(): void {
    if (this.migrating?.timer) clearTimeout(this.migrating.timer);
    this.migrating = null;
  }

  /** Out of the session's hands: a hero it held down gets up here (single player has no one to revive them). */
  private release(): void {
    if (this.d.combat.net && this.d.combat.isDown) this.d.combat.netRespawn(1);
  }

  private teardown(): void {
    clearInterval(this.ticker);
    this.release();
    this.victory = null;
    this.hud.cinematic(false);
    this.net?.end();
    this.d.combat.net = null;
    this.d.game.online = false;
    this.d.game.background(false);
    this.shareWorld(null);
    for (const r of this.remotes.values()) this.dropRemote(r);
    this.remotes.clear();
    this.frozenAt = null;
    this.heldAt = null;
    this.session = null;
    this.net = null;
    this.hud.match(null);
    this.hud.badge(null);
    this.hud.podium(null);
    this.hud.board(null);
    this.hud.death(null);
    this.hud.storm(false);
  }

  leave(): void {
    this.stopMigration();
    for (const b of this.bots) b.s.leave();
    this.bots = [];
    this.session?.leave();
    this.teardown();
    this.stage = 'home';
  }

  private toLobby(): void {
    this.release();
    this.victory = null;
    this.hud.cinematic(false);
    this.net?.end();
    this.d.combat.net = null;
    this.hud.podium(null);
    this.hud.openLobby();
  }

  /**
   * Into a session (role) or out (null): the same broken world on every screen. The host says when a house is down or
   * back; whoever throws a house tells the others where it landed; nobody rebuilds near any player.
   */
  private shareWorld(role: 'host' | 'guest' | null): void {
    const b = this.d.breakables;
    b.releaseFrom();
    b.shared(role !== null, role === 'guest');
    if (role === null) { b.onState = undefined; b.onLift = undefined; b.onLanded = undefined; b.others = () => []; return; }
    b.onState = (x) => { if (this.playing && (x.state === 'rubble' || x.state === 'intact')) this.net?.houseState(x.home, x.state); };
    b.onLift = (x) => { if (this.playing) this.net?.lifted(x.home); };
    b.onLanded = (x, px, py, pz) => { if (this.playing) this.net?.landed(x.home, { x: px, y: py, z: pz }); };
    b.others = () => [...this.remotes.values()].filter((r) => r.last).map((r) => r.at);
  }

  private setName(n: string): void {
    this.name = n.slice(0, 16) || this.name;
    try { safeStorage()?.setItem('ginseng.net.name', this.name); } catch { /* fine */ }
  }

  // ---- per step / frame ----
  /** The help sign's heartbeat clock (seconds) and when it last sounded. */
  private helpT = 0;
  private helpLast = -1e9;

  update(dt: number, input: { locked: boolean; reviveHeld: boolean; tabHeld: boolean; enter: boolean; join: boolean; next?: boolean }): void {
    const n = this.net;
    this.stepVictory(dt);
    if (input.next) this.watchNext();
    for (const b of this.bots) b.step(dt);
    this.hub?.advance(dt * 1000);
    if (!n || !this.session) return;
    n.holdingRevive = input.locked && input.reviveHeld;
    n.update(dt);
    // (The step can end the session: the host gone, kicked, the network down. Nothing more to do for it then.)
    if (!this.session || this.net !== n) return;
    if (this.session.phase === 'lobby' && !this.hud.lobbyOpen && this.d.combat.net) this.toLobby();
    this.board = input.tabHeld && !!n.matchState;
    if (input.enter && input.locked && !this.hud.chatOpen) this.hud.openChat();
    this.joinIn = Math.max(0, this.joinIn - dt);
    if (input.join && input.locked) this.joinHost();
    const c = this.d.controller;
    if (this.flingSpeed > 0 && c.flung <= 0.9 && c.mode !== 'air' && c.mode !== 'fly') {
      const dmg = Math.round(PVP.impact * Math.max(0, this.flingSpeed - 8));
      this.flingSpeed = 0;
      // (Only in the fight: not through a spawn shield, nor after the round is over.)
      const ms = n.matchState, me = ms?.p[this.session.slot];
      if (dmg > 0 && ms?.phase === 'live' && me && !me.shield && !me.spectator) this.d.combat.pvpHurt(dmg, { x: 0, z: 0 }, 0, 'a throw');
    }
    if (this.frozenAt) { c.pos.x = this.frozenAt.x; c.pos.z = this.frozenAt.z; c.vel.x = 0; c.vel.z = 0; }
    if (this.heldAt) {
      if (performance.now() > this.heldUntil || !this.net?.versus) this.heldAt = null;
      else {
        // (Eased onto the grip: holds come ten times a second, the hand moves between them.)
        const h = this.heldAt, k = Math.min(1, dt * 14);
        c.pos.x += (h.x - c.pos.x) * k; c.pos.y += (h.y - c.pos.y) * k; c.pos.z += (h.z - c.pos.z) * k;
        c.vel.x = c.vel.y = c.vel.z = 0;
        c.mode = 'air';
      }
    }
  }

  render(dt: number): void {
    const s = this.session;
    this.hud.setOnline(this.online);
    if (this.hud.lobbyOpen) {
      this.hud.renderLobby({
        stage: this.stage, code: this.code, isHost: !!s?.isHost, members: s?.members ?? [], mySlot: s?.slot ?? -1, mode: s?.mode ?? 'coop',
        canStart: !!s?.canStart && (s.mode === 'coop' || s.members.length >= 2), rank: { rank: this.rank.rank, tier: this.rank.tier, toNext: this.rank.toNext },
        error: this.error || (s?.phase === 'connecting' ? '' : ''), name: this.name,
        arena: s?.arenaPick ?? 'pit', hostName: s?.member(0)?.name ?? 'the host', invite: this.code ? this.invite : '',
        board: this.ladder.top(12).map((e) => ({ name: e.name, rank: e.rank, tier: e.tier, wins: e.wins, matches: e.matches, me: e.id === this.ladder.me.id })),
        boardSize: this.ladder.size,
        playing: this.playing,
      });
    }
    if (!s || !this.net) return;
    const now = this.net.role === 'host' ? performance.now() : s.clock.hostNow(performance.now());
    const tags = [];
    let helpDown = false, helpNear = false;
    const c = this.d.controller.pos;
    for (const r of this.remotes.values()) {
      const m = s.member(r.slot);
      const color = this.net.mode === 'duo' && m ? TEAM_COLORS[m.team] : r.color;
      // (Co-op: friends off screen are pointed to at the edge; a downed one gets the help sign: a beam over them, HELP!
      // with their time left on the tag, a heartbeat (the playtest of 2026-11-21); a downed teammate in 2v2 too.)
      const mate = !this.net.versus || (this.net.mode === 'duo' && m?.team === s.me?.team);
      const dist = Math.hypot(r.at.x - c.x, r.at.z - c.z);
      r.help = r.down && mate && !this.d.combat.isDown;
      if (r.help) { helpDown = true; if (dist < REVIVE_RANGE) helpNear = true; }
      r.render(now, dt);
      tags.push({
        x: r.at.x, y: r.at.y, z: r.at.z, name: r.name, color, hp: r.hp, max: r.max, rank: r.last?.rk, bounty: !!(r.flags & 4), down: r.down,
        show: !!r.last && !(r.flags & 8), edge: !this.net.versus || (r.down && mate),
        prompt: r.down && mate ? helpPrompt(dist, this.net.downLeft(r.slot)) : undefined,
      });
    }
    this.hud.tags(tags);
    this.helpT += dt;
    if (helpPing(this.helpT, this.helpLast, helpDown, helpNear)) { this.helpLast = this.helpT; this.d.audio.heartbeat(); }
    const scale = !this.net.versus && s.members.length > 1 ? ` · MOBS ×${coopHpScale(s.members.length, false).toFixed(1)} HP` : '';
    this.hud.badge(this.playing ? `${MODE_NAMES[this.net.mode].toUpperCase()} · ROOM ${this.code} · ${s.members.length}/4${scale}${s.isHost ? '' : ` · ${s.me?.ping ?? 0} ms`}` : null);
    this.drawMatch(this.net.matchState);
  }

  /** Others as dots on the minimap. */
  dots(): Array<{ x: number; z: number }> {
    return [...this.remotes.values()].filter((r) => r.last).map((r) => ({ x: r.at.x, z: r.at.z }));
  }

  // ---- the match on screen ----
  private drawMatch(ms: MatchState | null): void {
    const s = this.session!;
    // (The winner's moment has the screen to itself.)
    this.hud.cinematic(!!this.victory);
    if (this.victory) { this.hud.match(null); this.hud.board(null); this.hud.storm(false); return; }
    if (!ms) {
      this.hud.match(null); this.hud.countdown(null); this.hud.board(null); this.hud.storm(false);
      // (Co-op: the downed player is told they are waiting for a friend, and for how long.)
      const left = this.net?.downFor ?? null;
      if (left !== null) { const v = downedSelf(left); this.hud.death(v.title, v.line); } else this.hud.death(null);
      return;
    }
    const me = ms.p[s.slot];
    const nm = (slot: number) => s.member(slot)?.name ?? `P${slot + 1}`;
    let line: string;
    if (ms.mode === 'ffa') {
      const top = Object.entries(ms.p).filter(([, p]) => p.present).sort((a, b) => b[1].score - a[1].score);
      const up = Object.values(ms.p).filter((p) => p.present && p.alive).length;
      line = `ROUND ${ms.round} · YOU ${me?.score ?? 0} · LEAD ${top[0] ? `${nm(Number(top[0][0]))} ${top[0][1].score}` : '-'} / ${ms.roundsToWin} · ${up} LEFT`;
    } else line = `${TEAM_NAMES[0].toUpperCase()} ${ms.roundWins[0]}  ·  ${ms.roundWins[1]} ${TEAM_NAMES[1].toUpperCase()}   (ROUND ${ms.round})`;
    const left = Math.max(0, ROUND_TIME - (ms.rt ?? 0));
    this.hud.match({ mode: ms.mode, line, clock: `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` });
    if (ms.phase !== this.lastPhase) {
      if (ms.phase === 'live' && this.lastPhase === 'countdown') { this.say('call-fight'); this.d.audio.stomp(); }
      this.lastPhase = ms.phase;
    }
    this.hud.countdown(ms.phase === 'countdown' ? (ms.t < 1 ? '3' : ms.t < 2 ? '2' : ms.t < 3 ? '1' : 'FIGHT') : null);
    if (me && !me.alive && ms.phase === 'live') {
      const killer = me.lastKiller >= 0 ? nm(me.lastKiller) : null;
      const w = this.watching >= 0 ? nm(this.watching) : null;
      this.hud.death(killer ? `KILLED BY ${killer.toUpperCase()}` : me.spectator ? 'WATCHING' : 'YOU FELL',
        me.down ? 'Your teammate can pick you up (hold Q)' : `Out until the next round${w ? ` · watching ${w} (Space: next)` : ''}`);
    } else this.hud.death(null);
    if (ms.phase === 'round-over' && ms.lastRound !== null && ms.lastRound >= 0 && ms.mode === 'ffa') this.hud.countdown(`${nm(ms.lastRound).toUpperCase()} TAKES ROUND ${ms.round}`);
    const a = this.net!.arenaDef, c = this.d.controller;
    this.hud.storm(ms.phase === 'live' && Math.hypot(c.pos.x - a.x, c.pos.z - a.z) > stormRadius(ms, a.r) * 0.92);
    if (this.board) {
      const rows: BoardRow[] = Object.entries(ms.p).filter(([, p]) => p.present).sort((x, y) => y[1].score - x[1].score).map(([k, p]) => {
        const slot = Number(k), m = s.member(slot);
        return { name: nm(slot), color: ms.mode === 'duo' && m ? TEAM_COLORS[m.team] : SLOT_COLORS[slot], cells: [ms.mode === 'duo' ? ms.roundWins[m?.team ?? 0] : p.score, p.kills, p.deaths, p.assists, Math.round(p.damage), slot === 0 ? '-' : (m?.ping ?? 0)] };
      });
      this.hud.board(['PLAYER', 'ROUNDS', 'K', 'D', 'A', 'DMG', 'PING'], rows);
    } else this.hud.board(null);
  }

  private showPodium(ms: MatchState): void {
    const s = this.session!;
    const nm = (slot: number) => s.member(slot)?.name ?? `P${slot + 1}`;
    const col = (slot: number) => (ms.mode === 'duo' ? TEAM_COLORS[s.member(slot)?.team ?? 0] : SLOT_COLORS[slot]);
    const win = ms.winner ?? [];
    const won = win.includes(s.slot);
    const order = Object.entries(ms.p).filter(([, p]) => p.present).map(([k]) => Number(k))
      .sort((a, b) => Number(win.includes(b)) - Number(win.includes(a)) || ms.p[b].score - ms.p[a].score || ms.p[b].kills - ms.p[a].kills);
    // Awards, worked out here from the shared ledger (the same on every machine).
    const awards = Match.from(structuredClone(ms)).podium().awards.map((a) => ({ ...a, name: nm(a.slot), color: col(a.slot) }));
    const me = ms.p[s.slot];
    const r = me ? this.rank.record({ won, kills: me.kills, assists: me.assists, awards: awards.filter((a) => a.slot === s.slot).length, mode: ms.mode }) : null;
    if (me) {
      const rounds = ms.mode === 'duo' ? ms.roundWins[s.member(s.slot)?.team ?? 0] ?? 0 : me.score;
      this.ladder.recordMatch({ name: this.name, rank: this.rank.rank, tier: this.rank.tier, won, rounds, kills: me.kills });
    }
    this.hud.podium({
      title: ms.mode === 'duo' ? `TEAM ${TEAM_NAMES[s.member(win[0] ?? 0)?.team ?? 0].toUpperCase()} WINS` : won ? 'VICTORY' : `${nm(win[0] ?? order[0]).toUpperCase()} WINS`,
      places: order.slice(0, 3).map((slot) => ({ name: nm(slot), color: col(slot), line: `${ms.p[slot].kills} kills · ${Math.round(ms.p[slot].damage)} dmg` })),
      awards,
      xp: r ? { gained: r.xp, rank: r.rankAfter, tier: this.rank.tier, toNext: this.rank.toNext, unlocked: r.unlocked.map((u) => u.name) } : null,
      host: s.isHost, votes: '',
    });
  }

  // ---- the winner's moment, and watching while dead ----
  /** The match is won: the cinematic on the winner first, the podium after it. */
  private startVictory(ms: MatchState): void {
    const s = this.session!;
    const slot = ms.winner?.[0] ?? -1;
    const c = this.d.controller;
    const r = slot === s.slot ? null : this.remotes.get(slot);
    if (slot < 0 || (slot !== s.slot && !r?.last)) { this.showPodium(ms); return; }
    const at = r ? { x: r.at.x, y: r.at.y, z: r.at.z } : { x: c.pos.x, y: c.pos.y, z: c.pos.z };
    const hero = ROSTER[r ? r.hero : this.d.heroIndex()]?.id ?? 'knight';
    this.victory = { v: new Victory(at, r ? r.at.yaw : c.yaw, hero), slot, ms };
    const name = s.member(slot)?.name ?? '';
    this.d.hud.announce(slot === s.slot ? 'VICTORY' : `${name.toUpperCase()} WINS`, { seconds: 3.5 });
    this.d.audio.fanfare();
    this.say(slot === s.slot || (ms.winner ?? []).includes(s.slot) ? 'call-victory' : 'call-defeat');
    this.hud.match(null);
    this.hud.death(null);
    this.hud.countdown(null);
  }

  private stepVictory(dt: number): void {
    const v = this.victory;
    if (!v) return;
    v.v.update(dt);
    // (A remote winner keeps moving a little: the camera follows where they are drawn.)
    const r = this.remotes.get(v.slot);
    if (r?.last) { v.v.at.x = r.at.x; v.v.at.y = r.at.y; v.v.at.z = r.at.z; }
    if (v.v.done) { this.victory = null; if (this.session) this.showPodium(v.ms); }
  }

  /** The victory's camera over the game's, while it plays. */
  cinematic(camera: PerspectiveCamera): boolean {
    const v = this.victory?.v;
    if (!v) return false;
    const c = v.camera();
    camera.position.set(c.pos.x, c.pos.y, c.pos.z);
    camera.lookAt(c.look.x, c.look.y, c.look.z);
    return true;
  }

  /** The local hero's victory emote and float (for main.ts's rig and the pose others get), or null. */
  winnerPose(): { emote: 'cheer' | 'dance' | null; lift: number } | null {
    const v = this.victory;
    if (!v || v.slot !== this.session?.slot) return null;
    return { emote: v.v.emote, lift: v.v.lift };
  }

  /** Dead in a live round: the living player the camera follows, or null. */
  watchFocus(): Pt | null {
    const n = this.net, s = this.session, ms = n?.matchState;
    const me = s && ms ? ms.p[s.slot] : undefined;
    if (!n || !s || !ms || !me || me.alive || ms.phase !== 'live' || this.victory) { this.watching = -1; return null; }
    const alive = (slot: number) => slot !== s.slot && !!ms.p[slot]?.alive && !!this.remotes.get(slot)?.last;
    if (!alive(this.watching)) {
      const pick = alive(me.lastKiller) ? me.lastKiller : Object.keys(ms.p).map(Number).find(alive);
      this.watching = pick ?? -1;
    }
    const r = this.remotes.get(this.watching);
    return r?.last ? r.at : null;
  }

  private watchNext(): void {
    const s = this.session, ms = this.net?.matchState;
    if (!s || !ms || this.watching < 0) return;
    const up = Object.keys(ms.p).map(Number).filter((k) => k !== s.slot && ms.p[k]?.alive && this.remotes.get(k)?.last).sort((a, b) => a - b);
    if (!up.length) return;
    this.watching = up[(up.indexOf(this.watching) + 1) % up.length];
  }

  private say(voice: string): void {
    void this.d.audio.voice(voiceUrl(voice), 1.1, 'announcer');
  }

  // ---- remote players ----
  private remote(slot: number): RemotePlayer {
    let r = this.remotes.get(slot);
    if (!r) {
      const m = this.session?.member(slot);
      r = new RemotePlayer(slot, m?.name ?? `Player ${slot + 1}`, m?.color ?? SLOT_COLORS[slot], {
        scene: this.d.scene,
        adopt: (z, o) => this.d.adopt(z, o),
        heightAt: (x, z, y) => this.d.heightAt(x, z, y),
        replay: (ctrl, el) => this.d.combat.replayCaster(ctrl, el),
        slurp: () => {},
        hearAt: (x, z) => Math.max(0, 1 - Math.hypot(x - this.d.controller.pos.x, z - this.d.controller.pos.z) / 40),
        groundAt: (x, z) => this.d.groundAt(x, z),
        rideSeat: (x, z) => this.d.rideSeat(x, z),
        gearModel: (kind) => this.d.gearModel(kind),
        living: (root) => this.d.living?.(root) ?? (() => {}),
      });
      this.remotes.set(slot, r);
    }
    const m = this.session?.member(slot);
    if (m) { r.name = m.name; if (r.color !== m.color) r.setColor(m.color); }
    return r;
  }

  private dropRemote(r: RemotePlayer): void {
    if (r.rival) { this.d.combat.removeRival(r.rival); r.rival = null; }
    r.dispose();
  }

  // ---- what the session does to this game ----
  private world(): NetWorld {
    const d = this.d, c = d.controller, self = this;
    const zoneOf = (x: number, z: number) => REALMS.find((r) => Math.hypot(x - r.x, z - r.z) < r.radius)?.id ?? 'island';
    const groundAt = (x: number, z: number): number => {
      const realm = REALMS.find((r) => Math.hypot(x - r.x, z - r.z) < r.radius);
      // (The floor, not a roof: probed from just above the realm's floor, or the island's own ground.)
      const base = realm ? realm.y : d.heightAt(x, z, -1000);
      return d.heightAt(x, z, base + 2);
    };
    return {
      now: () => performance.now(),
      pose(): LocalPose {
        const hp = d.combat.heroHp;
        return {
          x: c.pos.x, y: c.pos.y, z: c.pos.z, yaw: c.yaw, vx: c.vel.x, vy: c.vel.y, vz: c.vel.z, mode: c.mode,
          hero: d.heroIndex(), zone: zoneOf(c.pos.x, c.pos.z), hp: hp.hp, max: hp.max, rk: self.rank.rank, ...d.rigPose(),
          ...winnerBits(self.winnerPose()), gr: d.gear() || undefined, dl: d.dreamLeft() || undefined,
        };
      },
      heroDown: () => d.combat.isDown,
      partyCanSwitch: () => d.canSwitch(),
      respawn(share, at, yaw) {
        if (at) {
          const y = Number.isNaN(at.y) ? groundAt(at.x, at.z) : at.y;
          d.teleport(at.x, y, at.z, yaw ?? c.yaw);
          // (PvP: the match's spawn shield is the only cover, and it shows; no hidden frames on top of it.)
          d.combat.netRespawn(share, { x: at.x, y: y + 0.05, z: at.z }, true, self.net?.versus ? 0 : 1.5);
        } else d.combat.netRespawn(share, undefined, true, self.net?.versus ? 0 : 1.5);
      },
      hurt: (atk, el, by, kb) => d.combat.netHurt(atk, el, by, kb),
      pvpHurt: (dmg, kb, strength, by) => d.combat.pvpHurt(dmg, kb, strength, by),
      fling(v) {
        self.flingSpeed = Math.hypot(v.x, v.y, v.z);
        c.mode = 'air';
        c.vel = { x: v.x, y: Math.max(4, v.y), z: v.z };
        c.flung = 1.4;
        c.flungGravity = 1;
      },
      freeze(on) { self.frozenAt = on ? { x: c.pos.x, y: c.pos.y, z: c.pos.z } : null; },
      held(at) { self.heldAt = at; self.heldUntil = performance.now() + 600; },
      seized(e, phase) { if (e) d.combat.seizeBy(e, phase ?? 1); else d.combat.letGo(); },
      throwMob(e, v) { d.combat.carry.launch(e, v); },
      remotePose(slot, p) {
        const r = self.remote(slot);
        r.push(p);
        // PvP: whoever is here and not a teammate can be hit (a late joiner too).
        const n = self.net, s = self.session;
        if (n?.versus && !r.rival && self.d.combat.net) {
          const mine = s?.me?.team, theirs = s?.member(slot)?.team;
          if (!(n.mode === 'duo' && mine === theirs)) r.rival = d.combat.addRival(slot, r.name, 1000, 0.55, 1.8);
        }
      },
      remoteGone(slot) { const r = self.remotes.get(slot); if (r) { self.dropRemote(r); self.remotes.delete(slot); } d.breakables.releaseFrom(slot); },
      remoteCast(slot, m) {
        const r = self.remote(slot);
        const hero = ROSTER[r.hero]?.id ?? 'knight';
        r.cast(m.hero, m.slot, m.from, m.yaw, m.aim, !!m.kick, () => (ROSTER.find((h) => h.id === hero)?.element ?? 'lunar') as Element, self.aimV);
      },
      remoteShot(m) {
        d.combat.ghostShot(self.tmp.set(m.from[0], m.from[1], m.from[2]), new Vector3(m.v[0], m.v[1], m.v[2]), m.owner, m.kind, m.color, m.size, m.trail, m.g);
      },
      remoteBreak(m) { if (m.kind.startsWith('cleave:')) d.onCleave?.(m.kind.slice(7)); else applyBreak(d.breakables, m); },
      remoteDig(m) { d.dig(m.at[0], m.at[2], m.r, m.d ?? 0.6, m.sc); },
      remoteState: (k, st) => d.breakables.setState(k, st),
      remoteLift: (k, by) => d.breakables.remoteLift(k, by),
      reconcile: (k) => d.breakables.reconcile(k),
      remoteLand: (k, at) => d.breakables.remoteLand(k, at.x, at.y, at.z),
      brokenKeys: () => d.breakables.entries.filter((e) => e.state === 'rubble').map((e) => e.home),
      boardOut: () => { this.ladder.touch(this.name, this.rank.rank, this.rank.tier); return this.ladder.share(); },
      boardIn: (l) => this.ladder.merge(l),
      remoteAt(slot) { const r = self.remotes.get(slot); return r?.last ? r.at : null; },
      mobs: () => d.combat.enemies,
      enemyByNet: (id) => d.combat.enemyByNet(id),
      netHit: (e, dmg, kb, s, el, heavy, crit, by, at) => d.combat.netHit(e, dmg, kb, s, el, heavy, crit, by, new Vector3(at.x, at.y, at.z)),
      netKilled: (e, near, by) => d.combat.netKilled(e, near, by),
      netSpawn: (id, kind, x, z, yaw, summoned, runner) => { d.combat.netSpawn(id, kind, x, z, yaw, summoned, runner); },
      runtimeMobs: () => d.combat.runtimeMobs(),
      despawn: (e: Enemy) => d.combat.despawn(e),
      sever: (e, part) => d.combat.netSever(e, part),
      setCoopScale: (f) => d.combat.setCoopScale(f),
      leaveArena: () => d.leaveArena(),
      worldEvent: (k, st, at, zone) => d.worldEvent(k, st, at, zone),
      goTo(at, _zone) {
        const y = d.heightAt(at.x, at.z, at.y + 3);
        d.teleport(at.x, y, at.z, d.controller.yaw);
      },
      arena(a: Arena | null, rivals) {
        for (const r of self.remotes.values()) if (r.rival) { d.combat.removeRival(r.rival); r.rival = null; }
        d.arenaOn?.(!!a);
        if (!a) { d.combat.pitFrogs(null); d.combat.restoreMobs(); return; }
        d.combat.stashMobs();
        // (The Pit's frogs, to grab and throw at a rival: 2026-11-21.)
        d.combat.pitFrogs(a.id === 'pit' ? a : null);
        for (const rv of rivals) {
          const r = self.remote(rv.slot);
          r.rival = d.combat.addRival(rv.slot, rv.name, 1000, 0.55, 1.8);
        }
      },
      feed(killer, spell, victim) {
        const s = self.session;
        const who = (slot: number) => ({ name: s?.member(slot)?.name ?? (slot < 0 ? 'The storm' : `P${slot + 1}`), color: self.net?.mode === 'duo' ? TEAM_COLORS[s?.member(slot)?.team ?? 0] : SLOT_COLORS[Math.max(0, slot)] });
        self.hud.feed(killer >= 0 && killer !== victim ? who(killer) : null, prettySpell(spell), who(victim));
        if (killer === s?.slot && victim !== killer) { self.hud.hitmark(true); d.audio.multiKill(2); }
      },
      call(c2) {
        self.hud.call(c2.text.split(' · ')[0].toUpperCase(), c2.text.split(' · ')[1] ?? '');
        if (c2.voice) self.say(c2.voice);
      },
      toast: (text, color) => self.hud.toast(text, color),
      mark(slot, at, kind) {
        const m = self.session?.member(slot);
        self.hud.toast(`${m?.name ?? 'Someone'}: ${kind === 'enemy' ? 'enemy here!' : kind === 'loot' ? 'loot!' : 'over here'}`, m?.color);
        d.combat.ghostShot(self.tmp.set(at.x, at.y + 6, at.z), new Vector3(0, -0.01, 0), 'player', 'bolt', m?.color ?? 0xffffff, 0.6, undefined, 0);
      },
      chat(slot, text) { const m = self.session?.member(slot); self.hud.toast(`${m?.name ?? '?'}: ${text}`, m?.color); },
      hitmark: (kill) => self.hud.hitmark(kill),
      matchChanged: () => {},
      over: (ms) => self.startVictory(ms),
      setHero: (i) => d.setHero(i),
      pvpLanded(victim, dmg, shield, dodged) {
        d.combat.pvpLanded(victim, dmg, shield, dodged);
        if (!shield && !dodged) self.hud.hitmark(false);
      },
      // One shared pile (co-op loot): the host's, thrown here as there; first grab keeps it (the host decides).
      netLoot(list) {
        const ok: SharedPickup[] = [];
        for (const q of list) { const drop = validDrop(q.d); if (drop) ok.push({ id: q.id, drop, at: q.at, vel: q.v }); }
        d.combat.loot.spawnShared(ok);
      },
      lootAsked(id) {
        if (!d.combat.loot.byId(id)) return false;
        d.combat.loot.taken(id, false);
        return true;
      },
      lootTaken(id, mine) { d.combat.loot.taken(id, mine); },
      frogAt(i, at) { d.combat.frogAt(i, at); },
      boats: () => d.boats?.() ?? [],
      followBoats: (b) => d.followBoats?.(b),
      reviving(slot, t) {
        if (slot === null) return;
        // (setInteract writes HTML: a player's name is escaped.)
        d.hud.setInteract(`Reviving ${escapeHtml(self.session?.member(slot)?.name ?? '')} ${Math.round(t * 100)}%`);
      },
    };
  }

  // ---- outgoing world changes (main.ts's combat deps call these) ----
  /** The last strike of a thrown body sent to the others (ImpactPace: not one a frame). */
  private lastImpact: ImpactMark | null = null;

  breakAt(x: number, y: number, z: number, r: number, kind: string, dx?: number, dz?: number): void {
    if (!this.playing) return;
    if (kind === 'impact') {
      const now = performance.now() / 1000;
      if (!impactDue(this.lastImpact, x, y, z, now)) return;
      this.lastImpact = { x, y, z, at: now };
    }
    this.net?.breakAt({ t: 'break', at: [r2(x), r2(y), r2(z)], r: r2(r), kind, ...(dx !== undefined ? { dir: [r2(dx), r2(dz ?? 0)] as [number, number] } : {}) });
  }

  dug(x: number, y: number, z: number, r: number, depth = 0.6, scorch?: 'burnt' | 'frozen'): void {
    if (this.playing) this.net?.dig({ t: 'dig', at: [r2(x), r2(y), r2(z)], r: r2(r), d: r2(depth), ...(scorch ? { sc: scorch } : {}) });
  }

  // ---- loopback bots (?mpbots=N&mode=coop|ffa|duo): headless checks of the whole guest path in one page ----
  startBots(n: number, mode: 'coop' | 'ffa' | 'duo', arena?: ArenaId): void {
    const hub = new LoopbackHub({ latency: 40 });
    this.hub = hub;
    const now = () => performance.now();
    const hostT = hub.listen('H');
    this.code = 'BOTS0';
    this.open(hostT, 'host');
    for (let i = 0; i < n; i++) {
      const s = new Session({ transport: hub.connect(`B${i}`, 'H'), role: 'guest', host: 'H', ver: NET_VERSION, me: { name: `Bot ${i + 1}`, hero: (i + 1) % 3, rank: 1 + i * 7 }, now });
      const w = new BotWorld(this.d.controller, i);
      // (They share this page's mobs: the host's, with its ids; their blows still go over the wire.)
      w.enemies = this.d.combat.enemies;
      const nb = new NetGame(s, w);
      s.onStart((info) => nb.begin(info));
      this.bots.push({ s, n: nb, w, step: (dt) => { w.step(dt, nb); nb.update(dt); } });
    }
    const go = () => {
      const s = this.session;
      if (!s || s.members.length < n + 1) { setTimeout(go, 200); return; }
      s.setMode(mode);
      if (arena) s.setArena(arena);
      setTimeout(() => this.session?.start(), 400);
    };
    setTimeout(go, 300);
  }

  get botWorlds(): BotWorld[] { return this.bots.map((b) => b.w); }
}

/** A bot guest's game: it walks round the host, swings at what is near, casts now and then. */
export class BotWorld implements NetWorld {
  x: number; y: number; z: number; yaw = 0;
  hp = 1000; max = 1000; down = false;
  private t = 0;
  hits = 0;
  hurts = 0;
  readonly pvpTaken: number[] = [];
  enemies: Enemy[] = [];
  readonly at = new Map<number, Pt>();
  /** Velocity of the last step (m/s), sent in the pose: the remote rig walks by it, and plays its idle at rest. */
  private vx = 0;
  private vz = 0;
  /** A spot to stand on (a scripted shot of the squad at rest): no orbit, no blows, no casts. */
  private spot: { x: number; z: number; yaw: number } | null = null;
  hold(x: number | null, z = 0, yaw = 0): void { this.spot = x === null ? null : { x, z, yaw }; }
  constructor(private readonly host: ControllerState, readonly i: number) { this.x = host.pos.x + 3 + i; this.y = host.pos.y; this.z = host.pos.z + 2; }
  now(): number { return performance.now(); }
  step(dt: number, n: NetGame): void {
    this.t += dt;
    // (Beaten down: the session takes it from here, as for a real player.)
    if (!this.down && this.hp <= 0) { this.down = true; n.down(); }
    if (this.down) return;
    this.y = this.host.pos.y;
    if (this.spot) {
      this.x = this.spot.x; this.z = this.spot.z; this.yaw = this.spot.yaw;
      this.vx = this.vz = 0;
      return;
    }
    // Orbit the host at 4-7 m, facing the way it walks (forward is (cos yaw, sin yaw): ModelRig.yawToRotation).
    const a = this.t * 0.4 + this.i * 2.1, r = 4 + this.i * 1.5;
    const tx = this.host.pos.x + Math.cos(a) * r, tz = this.host.pos.z + Math.sin(a) * r;
    const k = Math.min(1, dt * 2);
    const dx = (tx - this.x) * k, dz = (tz - this.z) * k;
    this.x += dx; this.z += dz;
    if (dt > 0) { this.vx = dx / dt; this.vz = dz / dt; }
    if (Math.hypot(dx, dz) > 1e-6) this.yaw = Math.atan2(dz, dx);
    // Every 1.5 s: a blow on the nearest mob (co-op) or the host (PvP).
    if (Math.floor(this.t / 1.5) !== Math.floor((this.t - dt) / 1.5)) {
      if (n.versus) n.pvp({ rival: 0 } as Enemy, 120, { x: 1, z: 0 }, 1, 'attack', null);
      else {
        const e = this.enemies.find((m) => m.alive && Math.hypot(m.pos.x - this.x, m.pos.z - this.z) < 12);
        if (e) { n.hit(e, 60, { x: 1, z: 0 }, 1, null, false, false, { x: e.pos.x, y: e.pos.y + 1, z: e.pos.z }); this.hits++; }
      }
      if (Math.floor(this.t / 6) !== Math.floor((this.t - dt) / 6)) n.cast(['knight', 'wren', 'orlan'][(this.i + 1) % 3], 0, { x: this.host.pos.x, y: this.host.pos.y, z: this.host.pos.z }, false);
    }
  }
  pose(): LocalPose {
    return { x: this.x, y: this.y, z: this.z, yaw: this.yaw, vx: this.vx, vy: 0, vz: this.vz, mode: 'ground', hero: (this.i + 1) % 3, zone: 'island', hp: this.hp, max: this.max, ld: 5 };
  }
  heroDown(): boolean { return this.down; }
  partyCanSwitch(): boolean { return false; }
  respawn(share: number, at?: Pt): void { this.down = false; this.hp = this.max * share; if (at) { this.x = at.x; this.z = at.z; } }
  hurt(atk: number): void { this.hurts++; this.hp -= atk * 0.3; }
  pvpHurt(dmg: number): boolean { this.pvpTaken.push(dmg); this.hp -= dmg; return true; }
  fling(): void {}
  freeze(): void {}
  held(): void {}
  throwMob(): void {}
  setHero(): void {}
  pvpLanded(): void {}
  netLoot(): void {}
  lootAsked(): boolean { return false; }
  lootTaken(): void {}
  boats(): number[] { return []; }
  followBoats(): void {}
  remotePose(slot: number, p: PoseMsg): void { this.at.set(slot, { x: p.x, y: p.y, z: p.z }); }
  remoteGone(): void {}
  remoteCast(): void {}
  remoteShot(): void {}
  remoteBreak(): void {}
  remoteDig(): void {}
  remoteState(): void {}
  remoteLift(): void {}
  reconcile(): void {}
  remoteLand(): void {}
  brokenKeys(): string[] { return []; }
  boardOut(): unknown[] { return [{ id: `bot-${this.i}`, name: `Bot ${this.i + 1}`, rank: 1 + this.i * 7, tier: '', wins: this.i, rounds: this.i * 3, kills: this.i * 4, matches: this.i + 1, seen: Date.now() }]; }
  boardIn(): void {}
  remoteAt(slot: number): Pt | null { return this.at.get(slot) ?? null; }
  mobs(): Enemy[] { return this.enemies; }
  enemyByNet(): Enemy | undefined { return undefined; }
  netHit(): void {}
  netKilled(): void {}
  netSpawn(): void {}
  despawn(): void {}
  sever(): void {}
  setCoopScale(): void {}
  arena(): void {}
  leaveArena(): void {}
  worldEvent(): void {}
  goTo(at: Pt): void { this.x = at.x; this.z = at.z; }
  feed(): void {}
  call(): void {}
  toast(): void {}
  mark(): void {}
  chat(): void {}
  hitmark(): void {}
  matchChanged(): void {}
  over(): void {}
  reviving(): void {}
}

const r2 = (v: number): number => Math.round(v * 100) / 100;
const JOIN_EVERY = 20;

const END_TEXT: Record<EndReason, string> = {
  'host-left': 'The host ended the session',
  full: 'That room is full (4 players)',
  version: 'Your friend is on a different version of the game: both refresh the page',
  'not-found': 'Room not found: check the code',
  network: "Couldn't connect. Some school or office networks block this: try another network",
  kicked: 'The host removed you from the room',
  left: 'You left',
  taken: 'Could not open a room: try again',
  unavailable: 'This browser cannot do multiplayer (WebRTC is off)',
};

function applyBreak(b: MpDeps['breakables'], m: GameMsgOf<'break'>): void {
  const [x, y, z] = m.at;
  if (m.kind === 'impact') b.impact(x, y, z, m.r, m.dir?.[0] ?? 0, m.dir?.[1] ?? 0);
  else if (m.kind.startsWith('tear:')) b.tear(x, z, m.r, Number(m.kind.slice(5)) || 1);
  else b.damageAt(x, y, z, m.r, m.kind as never as BlowKind as never);
}

function winnerBits(w: { emote: 'cheer' | 'dance' | null; lift: number } | null): { em?: 'cheer' | 'dance'; lf?: number } {
  if (!w) return {};
  return { ...(w.emote ? { em: w.emote } : {}), ...(w.lift > 0.01 ? { lf: w.lift } : {}) };
}

function escapeHtml(t: string): string {
  return t.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

function prettySpell(id: string): string {
  if (id === 'attack') return 'struck down';
  return id.replace(/-/g, ' ');
}

function safeStorage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

export { ARENAS };
