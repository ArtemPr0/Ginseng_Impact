/**
 * The side adventures around the quests: carrying Croak in a sack, the Frog King's dream, riding a river boat with the
 * rowers and their beer, Yung Lune's challenge. Owns the quest state, the wallet the quest graph pays through, and what
 * F does before the usual targets (loot, talk). The conversations come from the Story once main.ts attaches one.
 */
import { Group, Vector3 } from 'three';
import { CASTLE_HALL, DREAM, DREAM_TERRACE, GRAVE_RING, GRAVEYARD, LAYOUT, LUNE_CASTLE } from '../data/world';
import type { EnemyKind } from '../data/enemies';
import type { Enemy } from '../combat/Enemy';
import { MODELS } from '../data/models';
import { voiceUrl } from '../data/voices';
import { itemDef } from '../items/Items';
import { loadModelOrWarn, ModelRig } from '../models/ModelRig';
import type { Audio } from '../audio/Audio';
import type { Rig } from '../characters/Rig';
import type { Inventory } from '../items/Inventory';
import type { ControllerState } from '../player/CharacterController';
import type { Hud } from '../ui/Hud';
import type { Teleport } from '../world/Interact';
import type { Npc } from '../world/NPCs';
import type { Boat, World } from '../world/World';
import { RISE } from '../world/ThroneKeeper';
import { dialogueFor, type DialogueNode, type DialogueWorld } from './Dialogue';
import type { Events } from './Events';
import { Quests, type QuestWallet } from './Quests';
import type { Story } from './Story';

/** Seconds in the frog's dream, and of the rowers' ale. */
/** Four minutes: long enough to walk the whole dream (the stair path, the mushroom grove, the corridor of eyes). */
/** How long the dream lasts (the Frog King: "about four minutes"). */
export const DREAM_SECONDS = 240;
const ALE_SECONDS = 180;
/** Croak is home when the sack is put down this close to his father. */
const HOME_RANGE = 8;
/** Where a passenger stands in a boat: in the bow, ahead of the rowers (boat frame). */
const SEAT = new Vector3(0, 0.36, -1.45);
/** A second passenger's place (co-op): in the stern, behind the rowers, facing the bow too. */
const STERN = new Vector3(0, 0.36, 1.5);
/** A friend this close to the bow is in it already. */
const TAKEN = 1.2;
/** The way the boat goes, in its own frame (riverDrifter moves it along its -z; the rowers face that way). */
const BOW = new Vector3(0, 0, -1);

export interface AdventureDeps {
  controller: ControllerState;
  world: World;
  hud: Hud;
  audio: Audio;
  inventory: Inventory;
  teleport: Teleport;
  /** The active hero's body (the sack hangs on it). */
  activeRig(): Rig;
  /** The hero's afflictions (poison, Sizzlin' Slowness), shown with the buffs. */
  debuffs(): Array<{ name: string; left: number }>;
  /** The world swirls (Renderer.trip). */
  trip?: (strength: number, seconds: number) => void;
  /** Bosses outside the spawn list (Yung Lune off his throne). */
  fight: { spawnBoss(kind: EnemyKind, x: number, z: number, yaw: number): Enemy; despawn(e: Enemy): void; find?(kind: EnemyKind): Enemy | null };
  /** The game's event bus: the feats here (the lick, the ale) and every quest step are announced on it. */
  events?: Events;
}

export class Adventures {
  readonly quests = new Quests();
  /** Seconds left in the dream (0: awake), of the ale buff, and the boat being ridden. */
  dreamLeft = 0;
  aleLeft = 0;
  riding: Boat | null = null;
  private readonly sack = new Group();
  private sackOn: Rig | null = null;
  private t = 0;
  /** The purse and the bag the quest graph charges and pays through (the Story is handed this one too). */
  readonly wallet: QuestWallet;
  /** What a conversation does to the game here: the sack, the lick, the ale, the challenge, the banners. */
  readonly dw: DialogueWorld;
  /** Where the conversations come from once main.ts attaches it (null: only the rowers talk, from Dialogue.ts). */
  story: Story | null = null;
  /** Co-op: every player here (this hero and friends), for the rings and rooms that raise bosses (null: this hero). */
  players: (() => Array<{ x: number; z: number }>) | null = null;
  /** Co-op: whether this machine is a guest (the host raises bosses; theirs come over the wire to everyone). */
  guest: (() => boolean) | null = null;
  /** Co-op: the longest dream clock among friends in the dream (null: none), so whoever follows one in wakes with them. */
  dreamClock: (() => number | null) | null = null;
  /** Co-op: something here others must see too (Croak into the sack, out of it at `at` = x, y, z, yaw). */
  onWorldEvent: ((k: string, st: string, at?: number[]) => void) | null = null;
  /** Rows an event running now puts over the quests on the tracker (the typo wave: TypoWaveEvent.tracker). */
  tracked: (() => Array<{ title: string; objective: string }>) | null = null;

  constructor(private readonly d: AdventureDeps) {
    this.quests.onChange = () => this.refreshHud();
    this.quests.events = d.events ?? null;
    this.wallet = {
      shards: () => d.inventory.shards,
      spend: (n) => d.inventory.spend(n),
      take: (id) => d.inventory.remove(id, 1),
      give: (id) => { d.inventory.add(id, 1); d.audio.loot(itemDef(id)?.rarity ?? 4); d.hud.announce(itemDef(id)?.name ?? id); },
      pay: (n) => { d.inventory.shards += n; d.audio.coins(6); d.hud.announce(`+${n} Gold Coins`); },
    };
    // A kill's reward (the Third Eye, the Grave Crown, Yung Lune's purse) is paid into the same purse.
    this.quests.wallet = this.wallet;
    this.sack.visible = false;
    void loadModelOrWarn('croak-bag', MODELS['croak-bag']?.label).then((g) => {
      if (!g) return;
      const rig = new ModelRig('croak-bag', g);
      rig.root.scale.multiplyScalar(0.85);
      this.sack.add(rig.root);
    });
    this.dw = {
      has: (id) => d.inventory.has(id),
      bagCroak: () => this.bagCroak(),
      lick: () => this.enterDream(),
      drinkAle: () => { this.aleLeft = ALE_SECONDS; d.audio.slurp(1); d.hud.announce("Rowers' Ale · stamina lasts longer"); d.events?.emit({ kind: 'feat', what: 'ale' }); },
      challengeKing: () => this.challengeKing(),
      announce: (text) => d.hud.announce(text),
    };
  }

  /**
   * The conversation to open with `npcId`: the Story's when one is attached (every NPC with a dialogue book, and the
   * rowers), else the rowers' from Dialogue.ts; null for the NPC's ordinary lines.
   */
  talk(npcId: string): DialogueNode | null {
    return this.story ? this.story.open(npcId) : dialogueFor(npcId, this.dw);
  }

  /** Plays a dialogue line's recorded voice as it opens. */
  readonly onLine = (node: DialogueNode): void => { if (node.voice) void this.d.audio.voice(node.voice, 1, 'npc'); };

  private npc(id: string): Npc | undefined {
    return this.d.world.npcs.find((n) => n.def.id === id);
  }

  private bagCroak(): void {
    // Only from 'active' (the graph's step): 'In you go.' again from a line left open bags nobody.
    if (!this.quests.step('croak', 'bagged', this.wallet)) return;
    this.showCroak(false);
    this.onWorldEvent?.('croak', 'bagged');
    void this.d.audio.voice(voiceUrl('croak-bagged'), 1);
    this.d.hud.announce('Croak is in the sack');
  }

  /**
   * After a save is loaded (quests.restore announces nothing): Croak, in the sack when the game was saved, is out of
   * the world with his boulder, as bagging him left them; out of the sack, both are in it. (The sack on the hero's
   * back follows the stage by itself.)
   */
  restored(): void {
    this.showCroak(this.quests.stage('croak') !== 'bagged');
  }

  /** Croak and his boulder in the world, or out of it while he rides in the sack. */
  private showCroak(on: boolean): void {
    const croak = this.npc('croak');
    if (croak) { croak.hidden = !on; croak.object.visible = on; }
    this.showSeat(on);
  }

  /** Croak's boulder: out of sight while he is in the sack (and left so when the island is shown again). */
  private showSeat(on: boolean): void {
    const seat = this.d.world.seatOf('croak');
    if (!seat) return;
    seat.root.visible = on;
    seat.root.userData.hidden = !on;
  }

  /** Puts the sack down where the hero stands, in `zone`: Croak climbs out there (home, if it is by his father). */
  private dropSack(zone: string | null): void {
    const c = this.d.controller;
    const croak = this.npc('croak');
    if (croak) {
      croak.hidden = false;
      croak.object.visible = true;
      croak.pos.set(c.pos.x + Math.cos(c.yaw) * 1.4, 0, c.pos.z + Math.sin(c.yaw) * 1.4);
      croak.pos.y = this.d.world.heights.heightAt(croak.pos.x, croak.pos.z, c.pos.y);
      croak.yaw = c.yaw + Math.PI;
    }
    const king = this.npc('frogking');
    const home = !!king && Math.hypot(king.pos.x - c.pos.x, king.pos.z - c.pos.z) < HOME_RANGE;
    if (home && king && croak) {
      // Home: he hops over to his father's side (not between you and the King).
      const a = Math.atan2(c.pos.z - king.pos.z, c.pos.x - king.pos.x) + Math.PI / 2;
      croak.pos.set(king.pos.x + Math.cos(a) * 2.4, 0, king.pos.z + Math.sin(a) * 2.4);
      croak.pos.y = this.d.world.heights.heightAt(croak.pos.x, croak.pos.z, king.pos.y + 1);
      croak.yaw = Math.atan2(c.pos.z - croak.pos.z, c.pos.x - croak.pos.x);
    }
    this.quests.step('croak', home ? 'returned' : 'active', this.wallet);
    // Out where the hero is (the island or a realm), sat on his boulder again: the world moves both into that zone.
    this.showSeat(true);
    if (croak) this.d.world.moveNpcToZone(croak, zone);
    if (croak) this.onWorldEvent?.('croak', 'out', [croak.pos.x, croak.pos.y, croak.pos.z, croak.yaw]);
    this.d.hud.announce(home ? 'Croak is home' : 'Croak climbs out of the sack');
    this.d.audio.footstep();
  }

  /**
   * A friend's world event (co-op): Croak into their sack (out of this world, as bagging him here does), or out of it
   * at `at` (x, y, z, yaw) in `zone`. This player's own quest is left as it is, and the Croak in this hero's own sack
   * stays there.
   */
  worldEvent(k: string, st: string, at: number[] | undefined, zone: string | null): void {
    if (k === 'lune') { this.luneEvent(st); return; }
    if (k === 'keeper') { this.keeperEvent(st); return; }
    if (k !== 'croak' || this.quests.stage('croak') === 'bagged') return;
    if (st === 'bagged') { this.showCroak(false); return; }
    if (st !== 'out' || !at || at.length < 4 || !at.every(Number.isFinite)) return;
    const croak = this.npc('croak');
    if (croak) { croak.pos.set(at[0], at[1], at[2]); croak.yaw = at[3]; }
    this.showCroak(true);
    if (croak) this.d.world.moveNpcToZone(croak, zone);
  }

  /**
   * Yung Lune in co-op: a guest's challenge reaches the host, who raises him; the host's "up" takes him off the throne
   * on every screen, "seated" / "beaten" put him back (the purse for a friend who was in the throne room for the win).
   */
  private luneEvent(st: string): void {
    const host = !this.guest?.();
    if (st === 'challenge') { if (host) this.challengeKing(); return; }
    if (host) return;
    if (st === 'up') this.seatLune(false);
    else if (st === 'seated' || st === 'beaten') {
      const p = this.d.controller.pos;
      this.luneSits(st === 'beaten' && Math.hypot(p.x - LUNE_CASTLE.x, p.z - LUNE_CASTLE.z) < LUNE_CASTLE.radius);
    }
  }

  private enterDream(): void {
    this.dreamLeft = DREAM_SECONDS;
    this.d.audio.cast();
    this.d.events?.emit({ kind: 'feat', what: 'lick' });
    // The lick hits: the world melts for a few seconds as the dream takes you.
    this.d.trip?.(1, 6);
    // On the sunflower terrace, at the head of the stepping stones, looking down them (they leave it east-north-east).
    const down = 0.28, T = DREAM_TERRACE;
    this.d.teleport(T.x + Math.cos(down) * 4, T.top + 0.05, T.z + Math.sin(down) * 4, down, DREAM.name);
  }

  private inDream(): boolean {
    const p = this.d.controller.pos;
    return Math.hypot(p.x - DREAM.x, p.z - DREAM.z) < DREAM.radius;
  }

  /** Ends the dream: you wake beside the Frog King (also when the party falls in it). */
  wake(): void {
    this.dreamLeft = 0;
    // 'done' after the first trip (and again, for nothing, after every other); once the god is slain it stays 'god'.
    this.quests.step('trip', 'done', this.wallet);
    this.d.trip?.(0.6, 3);
    const f = LAYOUT.frog;
    const x = f.x + 3.5;
    const z = f.z + 2;
    this.d.teleport(x, this.d.world.heights.heightAt(x, z), z, Math.PI, 'You wake beside the Frog King');
  }

  /** Picks up the lost sound on the far cup (Yung Lune's quest): into the bag, and on the bus as a pickup. */
  foundSound(): void {
    if (this.quests.stage('sound') !== 'active') return;
    this.d.inventory.add('lost-sound', 1);
    this.quests.step('sound', 'found', this.wallet);
    this.d.events?.emit({ kind: 'loot', item: 'lost-sound', rarity: itemDef('lost-sound')?.rarity ?? 4 });
    this.d.audio.loot(4);
    this.d.hud.announce('The Lost Sound');
  }

  /** Yung Lune off his throne: the seated king gives way to the boss in front of it until he is beaten or left. */
  private kingFight: { e: Enemy; t: number; beatenFor: number } | null = null;

  private challengeKing(): void {
    // A guest asks the host, who raises him for everyone (the playtest of 2026-11-21: a boss only one friend could see).
    if (this.guest?.()) { this.onWorldEvent?.('lune', 'challenge'); return; }
    const npc = this.npc('yunglean');
    if (!npc || this.kingFight) return;
    this.seatLune(false);
    const e = this.d.fight.spawnBoss('rift-king', npc.pos.x, npc.pos.z + 3, Math.PI / 2);
    this.kingFight = { e, t: 0, beatenFor: 0 };
    this.onWorldEvent?.('lune', 'up');
  }

  /** Sir Bonesworth off the castle hall's throne, defending it (the playtest of 2026-11-21, round 2). */
  private keeperFight: { e: Enemy; beatenFor: number; broke: boolean } | null = null;

  /**
   * He rises to fight for the throne: the host raises him for everyone; a guest asks the host. First the rise plays
   * (ThroneKeeper.RISE: the playtest of 2026-11-22, "stands up in a really cool way"), then he is an enemy (`updateKeeperFight`).
   */
  challengeKeeper(): void {
    if (this.guest?.()) { this.onWorldEvent?.('keeper', 'challenge'); return; }
    const L = this.d.world.crown;
    if (!L.seat || !L.keeper || this.keeperFight || L.keeper.state !== 'seated' || L.keeper.crownLost) return;
    L.keeper.rise();
    L.rose?.();
    this.onWorldEvent?.('keeper', 'rise');
  }

  /** The rise played out (host): he is an enemy now, where he landed in front of the seat, facing down the hall. */
  private keeperUp(): void {
    const L = this.d.world.crown;
    const s = L.seat;
    if (!s || !L.keeper || this.keeperFight) return;
    const e = this.d.fight.spawnBoss('throne-keeper', s.x, s.z + RISE.reach, Math.PI / 2);
    this.keeperFight = { e, beatenFor: 0, broke: false };
    L.keeper.fight();
    L.fighter = e;
    this.onWorldEvent?.('keeper', 'up');
  }

  /** Co-op: the host's word on the keeper (up, a heap of bones, seated again), or a guest's challenge on the host. */
  private keeperEvent(st: string): void {
    const L = this.d.world.crown;
    if (!this.guest?.()) { if (st === 'challenge') this.challengeKeeper(); return; }
    if (!L.keeper) return;
    if (st === 'rise') { if (L.keeper.state === 'seated') { L.keeper.rise(); L.rose?.(); } }
    else if (st === 'up') L.keeper.fight();
    else if (st === 'beaten') L.keeper.beaten();
    else if (st === 'lost') L.keeper.loseCrown();
    else if (st === 'seated') { L.keeper.seated(); L.fighter = null; }
  }

  private updateKeeperFight(dt: number): void {
    const f = this.keeperFight;
    const L = this.d.world.crown;
    // (A guest: the host's enemy as this screen has it, for his crown to ride on.)
    if (!f && L.keeper?.state === 'up' && !L.fighter?.alive) L.fighter = this.d.fight.find?.('throne-keeper') ?? null;
    // (The rise's clock: here, where it always runs; the hall only draws it, and only while someone is in it.)
    L.keeper?.tick(dt);
    // (The host's rise has played out: up he comes to fight. A rise everyone walked out of: he sits back down.)
    if (!f && L.keeper?.risen && !this.guest?.()) {
      if (this.anyWithin(CASTLE_HALL.x, CASTLE_HALL.z, 20)) this.keeperUp();
      else { L.keeper.seated(); this.onWorldEvent?.('keeper', 'seated'); }
      return;
    }
    if (!f) return;
    const left = !this.anyWithin(CASTLE_HALL.x, CASTLE_HALL.z, 20);
    if (f.e.alive && !left) return;
    if (!f.e.alive) {
      // One hit: a heap of bones on the floor for a few seconds, then he pulls himself together on his throne.
      if (!f.broke) { f.broke = true; L.keeper?.beaten(); this.onWorldEvent?.('keeper', 'beaten'); }
      f.beatenFor += dt;
      if (f.beatenFor < 4) return;
    }
    this.d.fight.despawn(f.e);
    this.keeperFight = null;
    L.fighter = null;
    L.keeper?.seated();
    this.onWorldEvent?.('keeper', 'seated');
  }

  /** Yung Lune on his throne (seated) or off it (up and fighting). */
  private seatLune(seated: boolean): void {
    const npc = this.npc('yunglean');
    if (npc) { npc.hidden = !seated; npc.object.visible = seated; }
    if (!seated) this.d.hud.announce('Yung Lune rises from the throne');
  }

  /** Whether any player here (this hero, and friends in co-op) is within `r` of (x, z). */
  private anyWithin(x: number, z: number, r: number): boolean {
    for (const p of this.players?.() ?? [this.d.controller.pos]) if (Math.hypot(p.x - x, p.z - z) < r) return true;
    return false;
  }

  /** The Grave Cyclops the candle ring raised (null when none), and whether the ring waits for you to step out first. */
  private graveFight: { e: Enemy; beatenFor: number } | null = null;
  private ringSpent = false;
  /** Seconds before the ring can raise him again after he was beaten (his old spawn's respawn: 300 s). */
  private ringRest = 0;

  /** The candle ring in the Alley of Graves: step in and the Grave Cyclops climbs out of the ground ahead of you. */
  private updateGraveRing(dt: number): void {
    if (this.guest?.()) return;
    // Anyone in the ring raises him (a friend too: the host raises him for all); he goes when nobody is left in the alley.
    const inRing = this.anyWithin(GRAVE_RING.x, GRAVE_RING.z, GRAVE_RING.r);
    if (!inRing) this.ringSpent = false;
    this.ringRest = Math.max(0, this.ringRest - dt);
    const f = this.graveFight;
    if (f) {
      const left = !this.anyWithin(GRAVEYARD.x, GRAVEYARD.z, GRAVEYARD.radius);
      if (f.e.alive && !left) return;
      if (!f.e.alive && !left) { f.beatenFor += dt; if (f.beatenFor < 2.5) return; }
      if (!f.e.alive) this.ringRest = 300;
      this.d.fight.despawn(f.e);
      this.graveFight = null;
      return;
    }
    if (!inRing || this.ringSpent || this.ringRest > 0) return;
    this.ringSpent = true;
    const R = GRAVE_RING.rise;
    const e = this.d.fight.spawnBoss('cyclops-lord', R.x, R.z, R.yaw);
    e.riseFromGrave(3);
    this.graveFight = { e, beatenFor: 0 };
    this.d.audio.cast();
    this.d.hud.announce('The Grave Cyclops rises');
  }

  private updateKingFight(dt: number): void {
    const f = this.kingFight;
    if (!f) return;
    f.t += dt;
    // (He fights in his castle's throne room: everyone leaving it is leaving the fight.)
    const left = !this.anyWithin(LUNE_CASTLE.x, LUNE_CASTLE.z, LUNE_CASTLE.radius) || f.e.returning;
    if (f.e.alive && !left) return;
    if (!f.e.alive) { f.beatenFor += dt; if (f.beatenFor < 2.5) return; }
    // Beaten or left: he sits back down.
    this.d.fight.despawn(f.e);
    this.kingFight = null;
    this.onWorldEvent?.('lune', f.e.alive ? 'seated' : 'beaten');
    this.luneSits(!f.e.alive);
  }

  /** Yung Lune back on his throne; beaten, his line and (the first time) his purse. */
  private luneSits(beaten: boolean): void {
    this.seatLune(true);
    if (!beaten) return;
    void this.d.audio.voice(voiceUrl('lean-beaten'), 1);
    // The purse is for the first win (the graph's 'crown', paid once: his death may have paid it already); after
    // that the fight is its own reward (and his drops).
    this.quests.step('crown', 'done', this.wallet);
    this.d.hud.announce('Yung Lune sits back down');
  }

  /**
   * Riding: the hero stands in the bow, ahead of the rowers, looking where the boat goes. Called every step and every
   * rendered frame too (a conversation pauses the game, but the river keeps carrying the boat).
   */
  pinToBoat(): void {
    const b = this.riding;
    if (!b) return;
    b.root.updateWorldMatrix(true, false);
    const at = b.root.localToWorld(this.seat.copy(this.inStern ? STERN : SEAT));
    const c = this.d.controller;
    c.pos.x = at.x; c.pos.y = at.y; c.pos.z = at.z;
    c.vel.x = c.vel.y = c.vel.z = 0;
    c.mode = 'ground';
    const ahead = this.seat.copy(BOW).applyQuaternion(b.root.quaternion);
    c.yaw = Math.atan2(ahead.z, ahead.x);
  }

  private readonly seat = new Vector3();
  /** In the stern: a friend had the bow when this hero climbed in. */
  private inStern = false;

  /** Climbs into `b`: the bow, or the stern if a friend stands in the bow already (co-op: one boat for two). */
  board(b: Boat): void {
    const [bow] = this.boatSeats(b);
    const others = (this.players?.() ?? []).slice(1);
    this.inStern = others.some((p) => Math.hypot(p.x - bow.x, p.z - bow.z) < TAKEN);
    this.riding = b;
  }

  /** The boat's two passenger places in the world now (bow, stern), with the way they face. */
  boatSeats(b: Boat): Array<{ x: number; y: number; z: number; yaw: number }> {
    b.root.updateWorldMatrix(true, false);
    const ahead = this.seat.copy(BOW).applyQuaternion(b.root.quaternion);
    const yaw = Math.atan2(ahead.z, ahead.x);
    return [SEAT, STERN].map((v) => { const w = b.root.localToWorld(this.seat.copy(v)); return { x: w.x, y: w.y, z: w.z, yaw }; });
  }

  /** Steps out of the boat over the side (into the river: swim to a bank). */
  leaveBoat(): void {
    const b = this.riding;
    if (!b) return;
    this.riding = null;
    const c = this.d.controller;
    const side = b.root.rotation.y;
    c.vel.x = Math.cos(side) * 3;
    c.vel.z = -Math.sin(side) * 3;
    c.vel.y = 5;
    c.mode = 'air';
  }

  /** F, before loot and talk: talk to the rowers, use the nearest door or boat, or put the sack down. */
  interact(zone: string | null): { label: string; act(): void } | null {
    if (this.riding) return { label: 'Talk to the rowers', act: () => this.openRowers?.() };
    const p = this.d.controller.pos;
    let best: { label: string; act(): void } | null = null;
    let bd = Infinity;
    for (const it of this.d.world.interactables) {
      if (it.zone !== zone) continue;
      const label = it.label();
      if (!label) continue;
      const dist = Math.hypot(it.pos.x - p.x, it.pos.z - p.z);
      if (dist < it.range && dist < bd && Math.abs(it.pos.y - p.y) < 4) { bd = dist; best = { label, act: () => it.act() }; }
    }
    if (this.quests.stage('croak') !== 'bagged') return best;
    // The sack goes down by his father, or where nothing else is in reach: a door or boat wins, and so does someone
    // to talk to (null: main.ts offers the talk), so carrying Croak never takes F away from the world.
    const drop = { label: 'Put the sack down', act: () => this.dropSack(zone) };
    const king = this.npc('frogking');
    if (king && Math.hypot(king.pos.x - p.x, king.pos.z - p.z) < HOME_RANGE) return drop;
    if (best) return best;
    return this.someoneNear(p) ? null : drop;
  }

  /** Someone to talk to within reach of `p` (as main.ts measures it for the talk prompt). */
  private someoneNear(p: { x: number; y: number; z: number }): boolean {
    return this.d.world.npcs.some((n) => !n.hidden && Math.hypot(n.pos.x - p.x, n.pos.z - p.z) < n.talkRange && Math.abs(n.pos.y - p.y) < 6);
  }

  /** Set by main: opens the rowers' conversation. */
  openRowers: (() => void) | null = null;

  /** Per step: the dream clock, the ale, the boat seat, the sack on the hero's back, the HUD. */
  update(dt: number): void {
    this.t += dt;
    // In the dream with no clock (a friend followed in with H, a reload in it): one starts, a friend's if they have one
    // (the playtest of 2026-11-21: five minutes in the dream, no countdown, never sent back).
    if (this.dreamLeft <= 0 && this.inDream()) { const f = this.dreamClock?.(); this.dreamLeft = f && f > 1 ? f : DREAM_SECONDS; }
    if (this.dreamLeft > 0) {
      this.dreamLeft -= dt;
      if (this.dreamLeft <= 0) this.wake();
    }
    if (this.aleLeft > 0) this.aleLeft = Math.max(0, this.aleLeft - dt);
    this.updateKingFight(dt);
    this.updateKeeperFight(dt);
    this.updateGraveRing(dt);
    this.d.controller.drainScale = this.aleLeft > 0 ? 0.5 : 1;
    this.pinToBoat();
    // The sack rides on whoever is in front, swaying with the walk.
    const rig = this.d.activeRig();
    const carrying = this.quests.stage('croak') === 'bagged';
    if (this.sackOn !== rig) { rig.root.add(this.sack); this.sackOn = rig; }
    this.sack.visible = carrying;
    if (carrying) {
      this.sack.position.set(0, 0.45, -0.42);
      this.sack.rotation.set(0.12 + Math.sin(this.t * 3.1) * 0.05, 0, Math.sin(this.t * 2.3) * 0.06);
    }
    this.refreshHud();
  }

  private refreshHud(): void {
    const buffs: Array<{ name: string; left: number }> = [];
    if (this.aleLeft > 0) buffs.push({ name: "Rowers' Ale", left: this.aleLeft });
    buffs.push(...this.d.debuffs());
    const live = this.tracked?.();
    this.d.hud.setQuests(live?.length ? [...live, ...this.quests.tracker()] : this.quests.tracker(), buffs);
    this.d.hud.setTimer(this.dreamLeft > 0 ? this.dreamLeft : null, 'The dream lasts');
  }
}
