import { bossPhase } from './Gerald';
import { GeraldArms, type ArmsDrive } from '../render/GeraldArms';
import { KNOCKDOWN_S, canKnockDown, knockdownLean, knockdownTilt } from './Knockdown';
import { loadModelOrWarn, ModelRig, yawToRotation } from '../models/ModelRig';
import { MissingModelPlaceholder } from '../models/Placeholder';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Box3, Color, Group, type HSL, type Mesh, type MeshStandardMaterial, type Object3D, Quaternion, type Sprite, SRGBColorSpace, Vector3 } from 'three';
import { MODELS, type ModelDef } from '../data/models';
import { glowSprite } from '../render/Glow';
import { leanDisc } from '../render/LeanCup';
import { pickGait } from './Gait';
import { launch, type Yeet, yeetStep } from './Yeet';
import { LeanBubble } from '../render/LeanBubble';
import { patchMolten, patchTrippy } from '../render/Materials';
import { patchDissolve } from '../render/CombatFx';
import { easeLean, slopeTarget, type Lean } from '../characters/SlopeLean';
import { modelOf, type EnemyDef, type OrbitModel } from '../data/enemies';
import { OctopusBody } from './OctopusBody';
import { disposeObject } from '../render/dispose';
import { PALETTE } from '../render/palette';
import type { WorldQuery } from '../player/CharacterController';
import { type AttackTokens, EnemyBrain, type EnemyState } from './EnemyBrain';
import type { BossAttack, BossAttackKind } from '../data/enemies';
import { ELEMENT_COLOR, tickAura, type Aura, type Element } from './Elements';
import { KNOCK_DECAY, lungePush, lungeRoom } from './Warnings';
import { limp, weakness } from './Sever';
import { attackOf, biteHead, CRAWL, crawlArm, crawlPitch, gaitOf, HOP, hopPose, hopSpeed, kickLeg, wriggle } from './Stance';
import { flightStep, thrownGround, type Flight } from './Carry';
import { BURN_LOOK, BURN_SLOW, burnChar, burnGlow, burning } from './Typos';

export type EnemyAction = { kind: 'melee' } | { kind: 'boss'; attack: BossAttackKind } | null;

/**
 * What the heroes' bursts do to a mob (seconds left of each): dazed on the spot, stumbling about at random (it has
 * lost the hero), fighting another mob instead of the hero, and everything at a fraction (`slowBy`) of its pace.
 */
export interface Afflictions { stun: number; confuse: number; brawl: number; slow: number; slowBy: number }

let nextId = 1;

/** Seconds the body lies before it burns away, when the death clip gives no better answer. */
const DEATH_HOLD = 1.4;
const DEATH_HOLD_MAX = 4;
/** A heap of bones lies a while before it crumbles away. */
const HEAP_HOLD = 6;
/** Seconds a dead body takes to burn away (CombatFx.patchDissolve's uniform runs 0 → 1). */
export const DISSOLVE = 0.9;
/** Getting up off a seat. */
const STAND_UP = 1.4;
/** How fast a scripted mob's drawn body takes up its script's `dy` (per second: a crouch is sunk into in about half a second). */
const SCRIPT_EASE = 6;
/** How fast a body turns to whom it fights (rad/s): a mob whips round, a boss comes about slowly (but always faces you). */
export const TURN_RATE = { mob: 7, boss: 3 } as const;
/** A melee mob without an attack token waits this far past its reach, circling at this share of its pace. */
export const TOKEN_HOLD = 1.5;
/** EnemyBrain's canAttack for a mob still walking round something to whom it hunts (`route`): no wind-up, no token taken. */
const NO_BLOW = (): boolean => false;
const STRAFE = 0.3;
/** A companion must stand this much nearer than whom an enemy fights now to draw it off (no flicking between two). */
export const MARK_MARGIN = 1;
/** The most a walker climbs in one move (a kerb, a stair); anything taller is a wall, never something to stand on. */
export const STEP_UP = 1.2;
/** How fast two aggro bodies standing in each other part (m/s, between them). */
export const SEPARATION = 2;

/** Whom an enemy can fight: a body's place (the hero's, or a companion's following them). */
export interface Mark { x: number; y: number; z: number }

/**
 * Which of `marks` an enemy at (x, z) goes for: marks[0] is the hero, the rest companions. A companion draws it only
 * within `aggro` and nearer than whom it fights now (`current`) by MARK_MARGIN; the hero always counts. A boss keeps
 * to the hero while the hero is within `aggro`, else goes for the nearest other mark within it.
 */
export function pickMark(x: number, z: number, marks: ReadonlyArray<{ x: number; z: number }>, current: number, aggro: number, boss: boolean, margin = MARK_MARGIN, heroDown = false): number {
  if (marks.length < 2) return 0;
  const far = (i: number) => Math.hypot(marks[i].x - x, marks[i].z - z);
  // A downed hero (waiting for a revive) is no mark while anyone else stands: the nearest of them, at any range
  // (the playtest of 2026-11-21).
  if (heroDown) {
    let best = 1;
    for (let i = 2; i < marks.length; i++) if (far(i) < far(best)) best = i;
    return best;
  }
  // A boss faces the hero while the hero is within its reach; out of it, the nearest other within it (a co-op friend in
  // the ring the host is far from: the playtest of 2026-11-21, a boss raised for a friend stood idle).
  if (boss) {
    if (far(0) <= aggro) return 0;
    let best = 0, bd = Infinity;
    for (let i = 1; i < marks.length; i++) { const d = far(i); if (d <= aggro && d < bd) { best = i; bd = d; } }
    return best;
  }
  let best = current > 0 && current < marks.length ? current : 0;
  let bd = far(best);
  if (best > 0 && bd > aggro) { best = 0; bd = far(0); }
  for (let i = 0; i < marks.length; i++) {
    if (i === best) continue;
    const d = far(i);
    if ((i === 0 || d <= aggro) && d < bd - margin) { best = i; bd = d; }
  }
  return best;
}

/** `yaw` turned toward `want` by at most `step` radians, the short way round (wrapped to ±π). */
export function turnToward(yaw: number, want: number, step: number): number {
  const d = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw));
  const y = yaw + (Math.abs(d) <= step ? d : Math.sign(d) * step);
  return Math.atan2(Math.sin(y), Math.cos(y));
}

/** The share of mobs that jump clear of a rune circle opening over them. */
const DODGE_CHANCE = 0.35;

/** A body a pack parts (separate): where it stands, its footprint's radius, and a nudge aside. */
export interface Separable { readonly pos: { x: number; z: number }; readonly radius: number; shove(dx: number, dz: number): void }

/**
 * Parts every pair of `bodies` standing nearer than their radii together: they move apart at SEPARATION m/s between
 * them, never past touching, the smaller giving the more way (a mob makes room for a boss, not the boss for it).
 * Pairwise: for the few bodies in a fight (CombatSystem passes the aggro ones), not the whole map.
 */
export function separate(bodies: ReadonlyArray<Separable>, dt: number): void {
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      const reach = a.radius + b.radius;
      let dx = b.pos.x - a.pos.x;
      let dz = b.pos.z - a.pos.z;
      const d = Math.hypot(dx, dz);
      if (d >= reach || reach <= 0) continue;
      if (d < 1e-4) {
        // Stood exactly on each other: part along a line of their own.
        const t = i * 2.4 + j * 0.9;
        dx = Math.cos(t);
        dz = Math.sin(t);
      } else {
        dx /= d;
        dz /= d;
      }
      const step = Math.min(reach - d, SEPARATION * dt);
      const share = b.radius / reach;
      a.shove(-dx * step * share, -dz * step * share);
      b.shove(dx * step * (1 - share), dz * step * (1 - share));
    }
  }
}

const _edge = new Color();
const _char = new Color(BURN_LOOK.char);
const _hsl: HSL = { h: 0, s: 0, l: 0 };

/**
 * The colour a body burns away in (the dissolve's edge, and the shock and sparks as it starts): its element's, lifted
 * to half lightness at least so the dark ones (the fog's navy) still glow.
 */
export function dissolveEdge(element: Element): number {
  const c = _edge.set(ELEMENT_COLOR[element]);
  c.getHSL(_hsl, SRGBColorSpace);
  if (_hsl.l < 0.5) c.setHSL(_hsl.h, _hsl.s, 0.5, SRGBColorSpace);
  return c.getHex();
}

/** Where an enemy lives: its spot (which moves along a patrol route), facing, and route. */
export interface EnemyHome { x: number; z: number; yaw?: number; patrol?: ReadonlyArray<readonly [number, number]>; sitY?: number }

const _pq = new Quaternion();
const _wq = new Quaternion();
const _aq = new Quaternion();
const _fq = new Quaternion();
const _fwd = new Vector3();
const _hq = new Quaternion();
/** A Mixamo spine's side axis (its local x): turning about it bends the body forward. */
const _hx = new Vector3(1, 0, 0);
const _sa = new Vector3();
const _sb = new Vector3();
const _st = new Vector3();
const _sq = new Quaternion();
const _sw = new Quaternion();
const _sp = new Quaternion();
const _ident = new Quaternion();
/** The bones a stance aims (Stance.ts), found once per model. */
interface StanceBones { arm: [Object3D | null, Object3D | null]; fore: [Object3D | null, Object3D | null]; hand: [Object3D | null, Object3D | null]; up: [Object3D | null, Object3D | null]; leg: [Object3D | null, Object3D | null]; foot: [Object3D | null, Object3D | null]; head: Object3D | null; top: Object3D | null }

/** Turns `bone` about a world axis from its pose now, returning the local rotation that results (not applied). */
function turnedAbout(bone: Object3D, axis: Vector3, angle: number, out = new Quaternion()): Quaternion {
  _pq.identity();
  bone.parent?.getWorldQuaternion(_pq);
  _wq.copy(_pq).multiply(bone.quaternion);
  _wq.premultiply(_aq.setFromAxisAngle(axis, angle));
  return out.copy(_pq.invert()).multiply(_wq);
}

/** How long a guest's own hit holds the bar down while the host's snapshots catch up (seconds). */
export const HIT_HOLD = 1;

/** Guest: a mob the host reports dead this long, with no kill told, fell before this player joined (netDrive). */
const HOST_DEAD_S = 2;
/** ...and is then this far past its death: beyond every hold, so its body goes straight to burning away. */
const GONE_DEAD_FOR = 60;

/** Scene-side enemy: a Meshy model (or a placeholder marker), movement, hit reactions, aura and defence debuff bookkeeping. */
export class Enemy {
  /** Seconds left of a dive down to the hero. */
  private dive = 0;
  private heroY = 0;
  readonly id = nextId++;
  /** Its id across machines in multiplayer (CombatSystem sets it; -1: this machine's alone). */
  netId = -1;
  /** In PvP: the player slot this body stands for (their own game moves it; -1: a mob). */
  rival = -1;
  readonly object = new Group();
  readonly brain: EnemyBrain;
  pos: { x: number; y: number; z: number };
  yaw = 0;
  hp: number;
  aura: Aura | null = null;
  defDown = { amount: 0, left: 0 };
  private knock = { x: 0, z: 0 };
  private flashLeft = 0;
  /** Seconds since it died. */
  deadFor = 0;
  /** Climbing out of a grave: seconds left of the climb, and its length (it rises from 1.9 m under the ground). */
  private graveRise = 0;
  private graveRiseLen = 1;
  private time = 0;
  private stepPhase = 0;
  /** Set by the combat system: dust + shake on heavy footsteps and slams. */
  onStomp?: (x: number, y: number, z: number) => void;
  /** The boss attack chosen for the current windup. */
  currentAttack: BossAttack | null = null;
  /** A swing asked for by a scripted move (a Matrix dash landing), played on the next clip update. */
  private wantSwing: { key: string; seconds: number } | null = null;
  /** The octopus's arms (EnemyDef.tentacles), moved in the shader from what it is doing. */
  octo: { slamAt(x: number, y: number, z: number, delay: number): void; spinFor(s: number): void; squirt(): void; drive(dt: number, s: ArmsDrive): void } | null = null;
  /** Whom it holds (world; Big Gerald's seize), for its arms to keep hold of; null when nobody. */
  holding: { x: number; y: number; z: number } | null = null;
  /** While he holds someone: his facing less their bearing from him, as it was when he took them (he turns to keep it). */
  private holdSide: number | null = null;
  /** The ground at (x, z) for something at `y` there (Big Gerald's arms lie on it). */
  private readonly groundAt = (x: number, z: number, y: number): number => this.world.heightAt(x, z, y);
  /** Where whom it fights stood at its last update. */
  private readonly markAt = { x: 0, y: 0, z: 0 };
  private octoPrev = { x: 0, z: 0 };
  private orbitAngle = Math.random() * Math.PI * 2;
  /** Set by the combat system when a bolt-summoned minion should vanish for good. */
  noRespawn = false;
  /** Called up by a boss: drops nothing, and leaves with its caster. */
  summoned = false;
  model: ModelRig | null = null;
  /** Parts torn off (Gore): their bones are held shrunk to nothing after every animation step until it respawns. */
  readonly severed: Object3D[] = [];
  readonly lost = new Set<string>();
  lostArms = 0;
  /** Held up by a hero (Carry): its AI waits and whoever holds it sets `pos`. */
  held = false;
  /**
   * Scripted by a scene (game/TypoInfect, Dg-6zsGzvl-'s typos): while set its brain waits and it stands at (x, z) on
   * the ground, facing `yaw` (the way (cos, sin) points), looping `clip` (`once`: played through and held instead).
   * `dy`: how far over (under, negative) that ground its body is drawn, in metres, eased: a crouch or a lie whose
   * clip turns the bones only and leaves the hips at standing height (the typos' borrowed moves) would float.
   * Hits still land, and a hero's hands still carry it off. Null: its own mind again.
   */
  script: { x: number; z: number; yaw: number; clip: string; once?: boolean; dy?: number } | null = null;
  /** The one-shot its script last started (started once, not every frame). */
  private scriptClip = '';
  /** Its script's `dy` as drawn now (eased to it, and back to nothing once let go). */
  private scriptDy = 0;
  /** Eaten by a black hole: how much of it is left to see (1 to 0), or -1; once dead it stays that small, hidden. */
  swallow = -1;
  /** While held: its tilt from swinging on its grip (Dangle), radians about world x and z; null: none. */
  swing: { x: number; z: number } | null = null;
  /** Thrown alive (Carry): flying until it lands. */
  thrown: Flight | null = null;
  /** It landed from a throw at `speed` m/s (the combat system hurts it and what it lands on). */
  onThrownLand?: (e: Enemy, speed: number) => void;
  /** Thrown: seconds left punching through a building (walls are not floors to land on: CarrySystem). */
  through = 0;
  /** Health share the last wear check was made at (Sever.wearCrossed). */
  wearFrom = 1;
  private hunched: { bone: Object3D; q: Quaternion } | null = null;
  /** Legs lost (Stance): the hop's phase (limbPhase), seconds since it fell onto its front (-1 standing), its lift this frame. */
  private limbPhase = 0;
  /** One leg: where it is in its hop (0..1, 0 standing), and seconds standing since its last balancing hop. */
  private hopU = 0;
  private hopIdle = 0;
  private crawlT = -1;
  private stanceLift = 0;
  private stanceRoot = false;
  private stanceBones: StanceBones | null = null;
  /** Bones the stance aimed this frame, put back before the mixer runs (it only rewrites values that change). */
  private readonly posed: Array<{ bone: Object3D; q: Quaternion }> = [];
  private posedN = 0;
  /** The red caps where parts came off (Gore removes them when it mends the body). */
  readonly stumps: Object3D[] = [];
  /** Called as it respawns (Gore.mend). */
  onRespawn?: (e: Enemy) => void;
  private placeholder: MissingModelPlaceholder | null = null;
  private lastState: EnemyState = 'idle';
  /** Animation bookkeeping: measured ground speed and direction, the one-shot clip in flight, procedural pose state. */
  private lastX = 0;
  private lastZ = 0;
  private lastYaw = 0;
  /** The body's slope lean (SlopeLean), eased, and the target it eases toward. */
  private readonly lean: Lean = { pitch: 0, roll: 0 };
  private readonly leanTarget: Lean = { pitch: 0, roll: 0 };
  private groundSpeed = 0;
  private farAnim = 1;
  private moveDirX = 0;
  private moveDirZ = 0;
  private stateClock = 0;
  private oneShot: 'attack' | 'hit' | 'death' | null = null;
  private wantFlinch = false;
  private lastFlinch = -10;
  private gaitPhase = Math.random() * 6;
  private lunge = 0;
  private flinch = 0;
  /** Walking back to its spot after losing the player (it heals and ignores the player on the way). */
  returning = false;
  /** How far from its spot this enemy will follow (its def's leash, or a default by size). */
  readonly territory: number;
  /** Sitting at its spot (seated mobs), and seconds left of getting up. */
  private seatedNow = false;
  private rising = 0;
  /** This wind-up's clip has been started (driveClips): once to a wind-up, whenever the body is first there for it. */
  private swung = false;
  /** Neutral mobs fight only once hit. */
  private provoked = false;
  /** Patrol: which leg of the route it is walking. */
  private leg = 0;
  /** The heroes' bursts on this mob, the mob it has been turned on, and its stumbling while confused. */
  readonly status: Afflictions = { stun: 0, confuse: 0, brawl: 0, slow: 0, slowBy: 1 };
  brawlTarget: Enemy | null = null;
  private wanderYaw = 0;
  private wanderIn = 0;
  /** A body that is not a model (a living moonsap bubble), and its hop: seconds into the current leap. */
  private bubble: LeanBubble | null = null;
  private hopT = -1;
  private bob = Math.random() * 6;
  /** Little lights circling its head while it is dazed, confused or fighting its own (created on first need). */
  private halo: Sprite[] | null = null;
  /** The fall into a heap of bones (collapse mobs): each bone's pose from → to, and the body's tip. */
  private heap: { t: number; bones: Array<{ b: Object3D; from: Quaternion; to: Quaternion; delay: number }>; tipAxis: Vector3; drop: number } | null = null;
  /** Death without a death clip (see topplePose): seconds into the topple, or -1. */
  private toppleT = -1;
  /** Knocked down (Knockdown.ts): seconds into it (-1 standing), and the blow's direction it fell along. */
  private downT = -1;
  private downK = { x: 0, z: 0 };
  /** Blown off its feet by an overkill (Yeet.ts): the flight, until it lands. */
  private yeet: Yeet | null = null;
  /** Dancing over a fallen hero (taunt), seconds left. */
  private tauntT = 0;
  /** The locomotion clip key it is walking or running in (Gait.pickGait holds it). */
  private gait = '';
  /** Whom it fights: a companion's place (the object it was handed in `marks`), or null for the hero (marks[0]). */
  private markRef: Mark | null = null;
  /**
   * The pack's attack tokens (CombatSystem hands them to the melee mobs): it takes one to wind up (EnemyBrain's
   * canAttack), and without one it waits its turn just out of reach (TOKEN_HOLD), circling one way, then the other.
   */
  tokens: AttackTokens<Enemy> | null = null;
  private readonly claim = (): boolean => !this.tokens || this.tokens.take(this);
  private strafe = Math.random() < 0.5 ? -1 : 1;
  private strafeIn = 2 + Math.random() * 2;
  /**
   * Burning away once dead (burnAway): its materials' dissolve uniforms (CombatFx.patchDissolve), how far it has burnt
   * (0..1), whether it has begun, and the meshes whose shadows it took away (given back as it respawns).
   */
  private dissolve: { amounts: Array<{ value: number }>; k: number; on: boolean; shadows: Object3D[] } | null = null;
  /** Set by the combat system: the burst as the body starts to burn away (a shock and sparks in its element's colour). */
  onDissolve?: () => void;

  /** New Game+ scales this body (1 in a first journey). Respawn and healing use it. */
  hpScale = 1;
  /**
   * Its own way to whom it hunts (set by the combat system: the typos round the church street's railings,
   * Typos.viaStreet): the place to walk to next, or `to` itself when nothing is between them.
   */
  route: ((from: { x: number; z: number }, to: Mark) => { x: number; z: number }) | null = null;
  /** One of a horde off its turn to move its bones (animate's `hold`): the clip time it is owed, paid on its next turn. */
  private animDebt = 0;
  /** Seconds it has been alight (Typos.burning), for its char and its flicker; 0 when not. */
  private burnT = 0;

  constructor(readonly def: EnemyDef, readonly spawn: EnemyHome, private readonly world: WorldQuery) {
    this.brain = new EnemyBrain({ ...def.brain });
    this.hp = def.maxHp;
    // On the ground under any roof or deck (a seat inside a pavilion, not its dome).
    const ground = 'groundAt' in world ? (world as { groundAt(x: number, z: number): number }).groundAt(spawn.x, spawn.z) : undefined;
    this.pos = { x: spawn.x, y: Math.max(world.heightAt(spawn.x, spawn.z, ground), def.floatAt ?? -Infinity) + def.hover + (def.flyAbove ?? 0), z: spawn.z };
    this.territory = def.leash ?? (def.boss ? 30 : 22);
    this.lastX = this.pos.x;
    this.lastZ = this.pos.z;
    if (spawn.yaw !== undefined) this.yaw = spawn.yaw;
    if (def.seated && spawn.sitY !== undefined) this.pos.y = spawn.sitY;
    if (def.scale) this.object.scale.setScalar(def.scale);
    this.object.position.set(this.pos.x, this.pos.y, this.pos.z);
    // A proxy is the hit body of something the world draws itself (the moon-shell snail): nothing to show.
    if (def.body === 'proxy') return;
    if (def.body === 'bubble') { this.bubble = new LeanBubble(def.bodyRadius, def.bubble); this.object.add(this.bubble.group); return; }
    void loadModelOrWarn(modelOf(def), def.name).then((g) => { if (g) this.useModel(modelOf(def), g); else this.showPlaceholder(); });
  }

  /** Starts a leap (the 'hop' move): `seconds` of arc, as high as `height`. */
  leap(seconds: number, height: number): void {
    this.hopT = 0;
    this.hopLen = seconds;
    this.hopH = height;
  }

  private hopLen = 0.6;
  private hopH = 1.2;

  /** Height of the leap in progress above the ground (0 when not leaping). */
  private get hopLift(): number {
    if (this.hopT < 0) return 0;
    const k = Math.min(1, this.hopT / this.hopLen);
    return Math.sin(Math.PI * k) * this.hopH;
  }

  private showPlaceholder(): void {
    if (this.model || this.placeholder) return;
    this.placeholder = new MissingModelPlaceholder(ELEMENT_COLOR[this.def.element]);
    this.object.add(this.placeholder.group);
  }

  /** When a marker standing in for a model began to shrink (deadFor), or -1 (a model burns away instead: burnAway). */
  private shrinkFrom = -1;
  /** A giant eye's tilt pivot (def.eye). */
  private eyePivot: Group | null = null;
  private eyeTilt = 0;

  /** Installs the loaded glTF as the body (its own material copies, so hit flashes stay per enemy). */
  useModel(id: string, gltf: GLTF): void {
    if (this.placeholder) { this.object.remove(this.placeholder.group); this.placeholder = null; }
    if (this.model) this.object.remove(this.model.root);
    this.model = new ModelRig(id, gltf, { cloneMaterials: true });
    if (this.def.trippy) for (const m of this.model.materials) patchTrippy(m);
    if (this.def.molten) for (const m of this.model.materials) patchMolten(m);
    // A shirt of another colour on a shared body (EnemyDef.tint): on this body's own material copies.
    if (this.def.tint !== undefined) for (const m of this.model.materials) m.color.setHex(this.def.tint);
    if (this.def.glow) for (const m of this.model.materials) { if (m.map) { m.emissiveMap = m.map; m.emissive.setHex(this.def.tint ?? 0xffffff); m.emissiveIntensity = this.def.glow; m.userData.baseEmissive = this.def.tint ?? 0xffffff; m.userData.baseIntensity = this.def.glow; m.needsUpdate = true; } }
    if (this.def.eye) {
      // A giant eye: the body hangs in a pivot that tilts to look at the hero, its living iris on the front.
      const box = new Box3().setFromObject(this.model.root);
      const cy = (box.min.y + box.max.y) / 2;
      this.eyePivot = new Group();
      this.eyePivot.position.y = cy;
      this.model.root.position.y -= cy;
      // Just the model's own painted iris and pupil (the user, 2026-11-14: a drawn iris over it read as a second pupil).
      const [, ay] = this.def.eye.axis;
      this.eyeTilt = Math.asin(ay);
      this.eyePivot.add(this.model.root);
      this.object.add(this.eyePivot);
    } else this.object.add(this.model.root);
    if (this.def.arms) {
      // Big Gerald reborn (2026-11-21): his eight long arms, skinned to bone chains and bent by FABRIK (GeraldArms).
      void loadModelOrWarn(this.def.arms, MODELS[this.def.arms]?.label).then((g) => {
        if (!g || this.octo) return;
        const arms = new GeraldArms(g.scene);
        this.object.add(arms.object);
        if (this.model) arms.setBody(this.model.root);
        this.octo = arms;
      });
    } else if (this.def.tentacles) {
      // (Its arms move far past the mesh's bounds: never culled for them.)
      let mesh: Mesh | null = null;
      this.model.root.traverse((o) => { if (!mesh && (o as Mesh).isMesh) mesh = o as Mesh; });
      if (mesh) {
        const m = mesh as Mesh;
        m.frustumCulled = false;
        m.geometry.computeBoundingBox();
        const b = m.geometry.boundingBox!;
        const R = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z);
        this.octo = new OctopusBody(m, m.geometry, this.model.materials, R);
      }
    }
    this.object.scale.setScalar(1);
    // One of a horde casts no shadow (EnemyDef.horde): each would be another skinned draw into the moon's shadow map.
    if (this.def.horde) this.model.root.traverse((o) => { o.castShadow = false; });
    if (!this.alive) this.model.play('death', true);
    const held = MODELS[id]?.held;
    if (held) void loadModelOrWarn(held.model, MODELS[held.model]?.label).then((g) => { if (g) this.hold(held, g); });
    const orbit = this.def.orbit;
    if (orbit && !this.gems) void loadModelOrWarn(orbit.model, MODELS[orbit.model]?.label).then((g) => { if (g) this.buildGems(g, orbit.model, orbit.count); });
  }

  /** Climbs out of the ground over `seconds` (standing up as it comes), then fights. */
  riseFromGrave(seconds: number): void {
    this.graveRise = this.graveRiseLen = seconds;
    this.rising = seconds;
    this.brain.state = 'chase';
    this.brain.stateTime = 0;
  }

  /** What circles the body (EnemyDef.orbit: diamonds or double cups), each with its glow, and when each grows back. */
  private gems: { group: Group; list: Array<{ obj: Group; back: number }>; t: number; spin: boolean; tumble: boolean } | null = null;

  private buildGems(gltf: GLTF, model: OrbitModel, n: number): void {
    const group = new Group();
    const list: Array<{ obj: Group; back: number }> = [];
    for (let i = 0; i < n; i++) {
      const rig = new ModelRig(model, gltf, { cloneMaterials: true });
      const obj = new Group();
      if (model === 'barrel') {
        // Junk off the drowned street (the octopus juggles it): a barrel, tumbling slowly, a faint sea-glow under it.
        rig.root.scale.setScalar(this.def.orbit?.size ?? 1);
        litWood(rig.materials);
        obj.add(rig.root, glowSprite(0x4ad8ff, 1.6, 0.3, true));
      } else if (model === 'lean-cup') {
        // A double cup brimming with lean, upright (it turns about its own axis, nothing spills), glowing purple.
        rig.root.scale.setScalar(2.4);
        rig.root.position.y = -0.2;
        const lean = leanDisc(0.17);
        lean.position.y = 0.15;
        obj.add(rig.root, lean, glowSprite(0xb36bff, 0.8, 0.45, true));
      } else {
        for (const m of rig.materials) { m.color.set(0xe9f2ff); m.emissive.set(0x6a8cff); m.emissiveIntensity = 0.5; }
        rig.root.scale.setScalar(0.5 + (i % 3) * 0.15);
        obj.add(rig.root, glowSprite(0xdff2ff, 0.7, 0.45, true));
      }
      group.add(obj);
      list.push({ obj, back: 0 });
    }
    this.gems = { group, list, t: Math.random() * 10, spin: model === 'gem', tumble: model === 'barrel' };
    // (In the scene, not on the body: the body's turn and scale would carry them.)
    this.object.parent?.add(group);
  }

  /**
   * Takes what circles it out of the scene (it is despawned or put away; review C12). Put away, they come back with the
   * body (animateGems); `free`d, they are gone for good.
   */
  dropGems(free: boolean): void {
    const g = this.gems;
    if (!g) return;
    g.group.removeFromParent();
    if (!free) return;
    disposeObject(g.group, true);
    this.gems = null;
  }

  /** Circles them round the body: a slow ring at chest height, bobbing; a thrown one grows back in. */
  private animateGems(dt: number): void {
    const g = this.gems;
    if (!g) return;
    if (!g.group.parent && this.object.parent) this.object.parent.add(g.group);
    g.t += dt;
    g.group.visible = this.alive && this.object.visible;
    const n = g.list.length;
    g.list.forEach((d, i) => {
      const a = g.t * 0.7 + (i / n) * Math.PI * 2;
      const rad = this.def.orbit?.radius ?? 1.6;
      const up = this.def.orbit?.height ?? 1.5;
      // (A juggler's toss: each one rises and falls on its own beat, higher the farther out it circles.)
      d.obj.position.set(this.pos.x + Math.cos(a) * rad, this.pos.y + up + Math.sin(g.t * 1.3 + i) * 0.45 * Math.max(1, rad / 1.6) * 0.6, this.pos.z + Math.sin(a) * rad);
      d.obj.rotation.y = g.t * (g.spin ? 2 : 0.6) + i;
      if (g.tumble) d.obj.rotation.x = g.t * 1.7 + i;
      d.back = Math.max(0, d.back - dt);
      d.obj.scale.setScalar(d.back > 0 ? Math.max(0.001, 1 - d.back / 4) ** 3 : 1);
    });
  }

  /** Takes the circling one nearest `to` (it grows back in 4 s): where it was, or null when all are gone. */
  takeGem(to: { x: number; y: number; z: number }): Vector3 | null {
    const g = this.gems;
    if (!g) return null;
    let best: { obj: Group; back: number } | null = null;
    let bd = Infinity;
    for (const d of g.list) {
      if (d.back > 0) continue;
      const dd = (d.obj.position.x - to.x) ** 2 + (d.obj.position.z - to.z) ** 2;
      if (dd < bd) { bd = dd; best = d; }
    }
    if (!best) return null;
    best.back = 4;
    return best.obj.position.clone();
  }

  /** Puts a weapon in the right hand (ModelDef.held), seated the way the heroes hold that model (its `grip`). */
  private hold(held: NonNullable<ModelDef['held']>, gltf: GLTF): void {
    const hand = this.model?.bone(/right.?hand$/i);
    if (!this.model || !hand) return;
    const rig = new ModelRig(held.model, gltf, { cloneMaterials: true });
    for (const m of rig.materials) {
      if (held.tint !== undefined) m.color.lerp(new Color(held.tint), 0.6);
      if (held.glow && m.map) { m.emissiveMap = m.map; m.emissive.set(held.tint ?? 0xffffff); m.emissiveIntensity = held.glow; }
      m.needsUpdate = true;
    }
    const grip = held.grip ?? MODELS[held.model]?.grip ?? { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, slide: 0 };
    const pivot = new Group();
    pivot.position.set(grip.x, grip.y, grip.z);
    pivot.rotation.set(grip.rx, grip.ry, grip.rz);
    rig.root.position.y = grip.slide;
    pivot.add(rig.root);
    const holder = new Group();
    holder.add(pivot);
    this.model.root.updateWorldMatrix(true, true);
    const ws = hand.getWorldScale(new Vector3());
    holder.scale.setScalar(1 / Math.max(1e-4, ws.y));
    hand.add(holder);
  }

  get alive(): boolean {
    return this.brain.state !== 'dead';
  }

  /** Turned on another mob (Orlan's smoke), and that mob still stands. */
  get brawling(): boolean {
    return this.status.brawl > 0 && !!this.brawlTarget?.alive && this.brawlTarget !== this;
  }

  /** Lays an affliction on (the longer of what it has and `seconds`); a slow keeps the stronger factor. */
  afflict(kind: 'stun' | 'confuse' | 'brawl' | 'slow', seconds: number, slowBy = 1): void {
    if (!this.alive) return;
    const s = this.status;
    s[kind] = Math.max(s[kind], seconds);
    if (kind === 'slow') s.slowBy = Math.min(s.slow > 0 && s.slowBy < 1 ? s.slowBy : 1, slowBy);
    // Shaken out of a seat or a calm patrol.
    if (kind !== 'slow') { this.seatedNow = false; this.rising = 0; this.provoked = true; }
  }

  /** Pace of everything it does: 1, or the slow's fraction while slowed. */
  get pace(): number {
    const worn = this.alive ? weakness(this.hp / (this.def.maxHp * this.hpScale)).pace : 1;
    // (Alight, it staggers on at a little over half its pace: Typos.BURN_SLOW.)
    return (this.status.slow > 0 ? this.status.slowBy : 1) * worn * limp(this.lost) * (burning(this) ? BURN_SLOW : 1);
  }

  get state(): EnemyState {
    return this.brain.state;
  }

  get aggro(): boolean {
    const s = this.brain.state;
    return !this.returning && (s === 'chase' || s === 'windup' || s === 'attack' || s === 'recover');
  }

  /** Its footprint's radius on the ground (bodyRadius × scale): what a pack parts by (separate). */
  get radius(): number {
    return this.def.bodyRadius * (this.def.scale ?? 1);
  }

  /**
   * Whom it fights: the place of the companion it went for (the very object handed to update in `marks`), or null for
   * the hero (and in a brawl).
   */
  get mark(): Mark | null {
    return this.markRef;
  }

  /** 0..1 of the wind-up behind it (0 outside one): its warning's fill. */
  get windupFill(): number {
    return this.brain.windupFill;
  }

  /** True while someone at `p` is a mark it would fight (pickMark's reach from where it stands) within its ground. */
  holdsFor(p: { x: number; z: number }): boolean {
    const giveUp = Math.max(this.territory + this.def.brain.aggroRange * 0.75, this.def.brain.aggroRange * 1.25);
    return Math.hypot(p.x - this.spawn.x, p.z - this.spawn.z) <= giveUp && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) <= this.def.brain.aggroRange;
  }

  /** A wind-up cut short (held, thrown, dazed): back to the chase, the pack's token and the warning let go. */
  private dropWindup(): void {
    if (this.brain.state !== 'windup') return;
    this.brain.state = 'chase';
    this.brain.stateTime = 0;
    this.tokens?.give(this);
  }

  /** A scripted mob's step (see `script`): on the ground at the scene's spot, facing its way, fighting nobody. */
  private followScript(s: NonNullable<Enemy['script']>, dt: number): void {
    // (Mid wind-up or blow, its turn goes back to the pack: frozen there it would keep the token the whole scene.)
    if (this.brain.state !== 'idle') { this.brain.state = 'idle'; this.brain.stateTime = 0; this.currentAttack = null; this.tokens?.give(this); }
    // (Still climbing out of a grave or getting up: that goes on, or it would stay half buried for the scene.)
    this.graveRise = Math.max(0, this.graveRise - dt);
    this.rising = Math.max(0, this.rising - dt);
    this.pos.x = s.x;
    this.pos.z = s.z;
    this.pos.y = Math.max(this.world.heightAt(s.x, s.z, this.pos.y - this.def.hover), this.def.floatAt ?? -Infinity) + this.def.hover;
    this.yaw = s.yaw;
    this.knock.x = this.knock.z = 0;
  }

  /** Gives up the chase: back to its spot, healing on the way (portals, leaving its territory, the player dying). */
  disengage(): void {
    if (!this.alive || this.returning) return;
    this.provoked = false;
    if (this.aggro) this.returning = true;
    this.brain.state = 'idle';
    this.brain.stateTime = 0;
    this.currentAttack = null;
  }

  /**
   * Advance AI + movement. `marks` are whom it may fight: the hero first, then the companions still standing (a brawl
   * passes just its foe). It goes for the nearest within its aggro (pickMark: a boss keeps to the hero), held fast
   * through a wind-up and its blow, turns to them at its turn rate and closes in. Returns an action the combat system
   * must resolve this step, against `mark`.
   */
  update(dt: number, marks: ReadonlyArray<Mark>, heroDown = false): EnemyAction {
    const player = this.chooseMark(marks, heroDown);
    this.heroY = player.y;
    this.markAt.x = player.x; this.markAt.y = player.y; this.markAt.z = player.z;
    if (this.eyePivot) {
      const dist = Math.hypot(player.x - this.pos.x, player.z - this.pos.z);
      const dy = player.y + 1 - (this.pos.y + this.eyePivot.position.y);
      const pitch = Math.max(-0.9, Math.min(0.9, Math.atan2(dy, Math.max(1, dist))));
      // (Plus the tilt that brings the eye's own line of sight, not the ball's front, onto the hero.)
      this.eyePivot.rotation.x += (this.eyeTilt - pitch - this.eyePivot.rotation.x) * Math.min(1, dt * 3);
    }
    this.time += dt;
    this.aura = tickAura(this.aura, dt);
    const st = this.status;
    st.stun = Math.max(0, st.stun - dt);
    st.confuse = Math.max(0, st.confuse - dt);
    st.brawl = Math.max(0, st.brawl - dt);
    st.slow = Math.max(0, st.slow - dt);
    if (st.slow <= 0) st.slowBy = 1;
    if (st.brawl <= 0) this.brawlTarget = null;
    // Slowed: it moves, winds up and recovers at a fraction of its pace.
    dt *= this.pace;
    if (this.defDown.left > 0) {
      this.defDown.left -= dt;
      if (this.defDown.left <= 0) this.defDown = { amount: 0, left: 0 };
    }
    if (!this.alive) {
      this.deadFor += dt;
      if (this.deadFor >= this.def.respawn) this.respawn();
      return null;
    }
    // Held by a hero: it kicks and waits. Thrown: it flies until it lands, then lies stunned a moment.
    // (Caught mid wind-up, held, thrown or dazed, the blow will not come: its turn and its warning go. Review C9.)
    if (this.held || this.thrown || st.stun > 0) this.dropWindup();
    if (this.held) return null;
    if (this.thrown) {
      const through = this.through;
      this.through = Math.max(0, through - dt);
      const hit = flightStep(this.thrown, this.pos, dt, (x, z) => thrownGround(this.world.heightAt(x, z, this.pos.y + 0.5), this.world.groundAt?.(x, z) ?? this.world.heightAt(x, z), this.pos.y, through));
      if (hit) { this.thrown = null; this.afflict('stun', 1.4); this.onThrownLand?.(this, hit); }
      return null;
    }
    // Scripted by a scene: put where it wants it, its brain waiting (after the hero's hands: carried or thrown wins).
    if (this.script) { this.followScript(this.script, dt); return null; }
    // Out of its territory (or out of this world, through a portal): walk home and heal.
    const playerFromHome = Math.hypot(player.x - this.spawn.x, player.z - this.spawn.z);
    // (A boss that cannot walk, like the seated Hollow King, still holds the player anywhere within its reach.)
    const giveUp = Math.max(this.territory + this.def.brain.aggroRange * 0.75, this.def.brain.aggroRange * 1.25);
    if (this.aggro && (playerFromHome > giveUp || Math.abs(player.y - this.pos.y) > 60)) this.disengage();
    if (this.returning) return this.walkHome(dt);
    // Dazed: stands where it is (knockback still settles).
    // (A flyer holds its height: stepTo adds the hover on top of flyAt, so pass the height without it.)
    if (st.stun > 0) { this.stepTo(this.pos.x, this.pos.z, dt, this.def.flying ? this.pos.y - this.def.hover : null); return null; }
    // Confused (and not fighting another mob): it has lost the hero and stumbles about, changing its mind often.
    if (st.confuse > 0 && !this.brawling) {
      this.wanderIn -= dt;
      if (this.wanderIn <= 0) { this.wanderIn = 0.6 + Math.random() * 0.9; this.wanderYaw = Math.random() * Math.PI * 2; }
      this.yaw += Math.atan2(Math.sin(this.wanderYaw - this.yaw), Math.cos(this.wanderYaw - this.yaw)) * Math.min(1, dt * 4);
      const v = this.def.speed * 0.45;
      let nx = this.pos.x + (Math.cos(this.yaw) * v + this.knock.x) * dt;
      let nz = this.pos.z + (Math.sin(this.yaw) * v + this.knock.z) * dt;
      const lx = nx - this.spawn.x;
      const lz = nz - this.spawn.z;
      const ld = Math.hypot(lx, lz);
      if (ld > this.territory) { nx = this.spawn.x + (lx / ld) * this.territory; nz = this.spawn.z + (lz / ld) * this.territory; this.wanderIn = 0; }
      if (this.brain.state !== 'idle' && this.brain.state !== 'chase') { this.brain.state = 'chase'; this.brain.stateTime = 0; }
      this.stepTo(nx, nz, dt, this.def.flying ? this.pos.y - this.def.hover : null);
      return null;
    }
    const dx = player.x - this.pos.x;
    const dz = player.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    // Seated at home: it sits facing its fire until the player comes near, then takes a moment to get up.
    if (this.def.seated && this.brain.state === 'idle') {
      if (!this.seatedNow && Math.hypot(this.pos.x - this.spawn.x, this.pos.z - this.spawn.z) < 1.3) { this.seatedNow = true; this.pos.x = this.spawn.x; this.pos.z = this.spawn.z; }
      if (this.seatedNow && this.spawn.sitY !== undefined) this.pos.y = this.spawn.sitY;
      if (this.seatedNow) {
        this.yaw = this.spawn.yaw ?? this.yaw;
        if (dist > this.brain.p.aggroRange) return null;
        this.seatedNow = false;
        this.rising = STAND_UP;
        this.brain.state = 'chase';
        this.brain.stateTime = 0;
      }
    }
    if (this.graveRise > 0) this.graveRise = Math.max(0, this.graveRise - dt);
    if (this.rising > 0) {
      this.rising -= dt;
      this.yaw += Math.atan2(Math.sin(Math.atan2(dz, dx) - this.yaw), Math.cos(Math.atan2(dz, dx) - this.yaw)) * Math.min(1, dt * 3);
      return null;
    }
    // Walking its route while nobody bothers it (its home moves with it).
    const calm = this.brain.state === 'idle' && !(this.def.neutral && this.provoked);
    if (calm && this.spawn.patrol && this.spawn.patrol.length > 1) {
      const [tx, tz] = this.spawn.patrol[this.leg % this.spawn.patrol.length];
      const hx = tx - this.pos.x;
      const hz = tz - this.pos.z;
      const hd = Math.hypot(hx, hz);
      if (hd < 0.8) this.leg++;
      else {
        this.yaw = Math.atan2(hz, hx);
        const step = Math.min(hd, this.def.speed * 0.55 * dt);
        this.stepTo(this.pos.x + (hx / hd) * step, this.pos.z + (hz / hd) * step, dt, this.def.flying && this.def.flyAbove ? this.flyHeight(-Infinity) : null);
        this.spawn.x = this.pos.x;
        this.spawn.z = this.pos.z;
      }
      if (this.def.neutral && !this.provoked) return null;
    }
    // Bosses choose their next attack before the brain enters windup, so the windup length matches it.
    // (Every frame of the chase: the brain can end its cooldown and wind up within one update, after this pick.)
    if (this.def.attacks && this.brain.state === 'chase') {
      const phase = bossPhase(hpShare(this));
      const pick = pickAttack(this.def.attacks, dist, phase);
      // Nothing in reach: no move held over (its reach would wind up nothing from afar), it closes to the nearest one's.
      if (!pick) {
        this.currentAttack = null;
        const near = this.def.attacks.filter((a) => (a.from ?? 1) <= phase).reduce((m, a) => Math.min(m, a.range), Infinity);
        if (Number.isFinite(near)) this.brain.p.attackRange = near;
      }
      if (pick) {
        this.currentAttack = pick;
        this.brain.p.attackRange = pick.range;
        this.brain.p.windup = pick.windup;
        this.brain.p.recover = pick.recover;
      }
    }
    // A neutral mob does not see the player until it has been hit; a passive one never sees them.
    const before = this.brain.state;
    // (A melee mob winds up only with one of the pack's attack tokens; a brawl with another mob needs none.)
    const ignore = this.def.passive || (this.def.neutral && !this.provoked && !this.brawling);
    // Its own way to them (`route`): while that leads somewhere else first (a railing between them), it starts no blow,
    // however near they stand on the other side.
    const via = this.route?.(this.pos, player);
    const viaLen = via && via !== player ? Math.hypot(via.x - this.pos.x, via.z - this.pos.z) : 0;
    const round = via !== undefined && viaLen > 0.05;
    const state = this.brain.update(dt, ignore ? Infinity : dist, round ? NO_BLOW : this.brawling ? undefined : this.claim);
    // Lost the player (outran, out of sight): walk back to its spot and heal on the way, never idle where it stopped.
    if (before === 'chase' && state === 'idle' && Math.hypot(this.pos.x - this.spawn.x, this.pos.z - this.spawn.z) > 1.5) {
      this.provoked = false;
      this.returning = true;
      this.currentAttack = null;
      return null;
    }
    let action: EnemyAction = null;
    if (state === 'attack') {
      if (this.def.attacks && this.currentAttack) {
        action = { kind: 'boss', attack: this.currentAttack.kind };
        const k = this.currentAttack.kind;
        if (k === 'hop') this.leap(this.def.body ? 0.55 : 0.9, this.def.body ? 1.4 : 4);
        // A charge, a bite or a leap throws the body at whom it fights (its warning is drawn along this run).
        const push = lungePush(this.def, k, dist);
        if (push > 0 && dist > 0.01) {
          this.knock.x += (dx / dist) * push;
          this.knock.z += (dz / dist) * push;
        }
      } else {
        action = { kind: 'melee' };
        if ((this.def.kind === 'beast' || this.def.kind === 'croc') && dist > 0.01) {
          const push = 9 * lungeRoom(this.def, dist);
          this.knock.x += (dx / dist) * push;
          this.knock.z += (dz / dist) * push;
        }
      }
    }

    // Facing and movement: it turns to whom it fights (a flyer along its circle) at its turn rate, never snapping round.
    let want: number | null = state === 'chase' || state === 'windup' || state === 'recover' ? Math.atan2(dz, dx) : null;
    let mx = 0;
    let mz = 0;
    if (state === 'chase' && dist > 0.01) {
      const ux = dx / dist;
      const uz = dz / dist;
      const pref = this.def.brain.preferredRange ?? 0;
      if (round) {
        // Its own way to them (`route`): toward the next place on it, facing the way it walks, and all the way there
        // (the stop distance and the waiting bands below measure the straight line, through the railing).
        mx = (via.x - this.pos.x) / viaLen;
        mz = (via.z - this.pos.z) / viaLen;
        want = Math.atan2(mz, mx);
      } else if (pref > 0) {
        if (dist > pref + 1.5) { mx = ux; mz = uz; }
        else if (dist < pref - 2) { mx = -ux; mz = -uz; }
        else { mx = -uz * 0.6; mz = ux * 0.6; } // strafe
      } else if (this.tokens && !this.brawling && !this.tokens.free(this)) {
        // No token (two of the pack are striking): it waits its turn just out of reach, circling slowly.
        const hold = this.def.brain.attackRange + TOKEN_HOLD;
        this.strafeIn -= dt;
        if (this.strafeIn <= 0) { this.strafe = -this.strafe; this.strafeIn = 2 + Math.random() * 2; }
        if (dist > hold + 0.5) { mx = ux; mz = uz; }
        else if (dist < hold - 0.5) { mx = -ux * 0.6; mz = -uz * 0.6; }
        else { mx = -uz * STRAFE * this.strafe; mz = ux * STRAFE * this.strafe; }
      } else if (dist > this.def.brain.attackRange * 0.8) {
        // Melee: close in to striking distance and hold there while the next blow cools down.
        mx = ux;
        mz = uz;
      }
    }
    if (this.def.flying && (state === 'chase' || state === 'recover')) {
      // Circle the player at the preferred range, banking.
      this.orbitAngle += dt * 0.55;
      const pref = this.def.brain.preferredRange ?? 14;
      const tx = player.x + Math.cos(this.orbitAngle) * pref;
      const tz = player.z + Math.sin(this.orbitAngle) * pref;
      const ddx = tx - this.pos.x;
      const ddz = tz - this.pos.z;
      const dd = Math.hypot(ddx, ddz) || 1;
      mx = ddx / dd;
      mz = ddz / dd;
      want = Math.atan2(mz, mx);
    }
    if (want !== null) this.yaw = turnToward(this.yaw, want, (this.def.boss ? TURN_RATE.boss : TURN_RATE.mob) * dt);
    // Big Gerald turns with whom he swings (2026-12-26): his arms grow from his body, and the one that took them
    // cannot reach round behind him; so they stay on the side of him they were seized on, and he goes round with them.
    if (this.holding && this.def.arms) {
      const bearing = Math.atan2(this.holding.z - this.pos.z, this.holding.x - this.pos.x);
      if (this.holdSide === null) this.holdSide = this.yaw - bearing;
      this.yaw = bearing + this.holdSide;
    } else this.holdSide = null;
    let nx = this.pos.x + (mx * this.def.speed + this.knock.x) * dt;
    let nz = this.pos.z + (mz * this.def.speed + this.knock.z) * dt;
    {
      const lx = nx - this.spawn.x;
      const lz = nz - this.spawn.z;
      const ld = Math.hypot(lx, lz);
      if (ld > this.territory) { nx = this.spawn.x + (lx / ld) * this.territory; nz = this.spawn.z + (lz / ld) * this.territory; }
    }
    // (Holding someone up in an arm, it keeps its own height: following them up, it would climb with them.)
    this.stepTo(nx, nz, dt, this.def.flying ? this.flyHeight(this.holding ? -Infinity : player.y) : null);
    return action;
  }

  /** Whom it goes for this step (pickMark), held fast through a wind-up and its blow (the blow goes where it was aimed). */
  private chooseMark(marks: ReadonlyArray<Mark>, heroDown = false): Mark {
    let i = this.markRef ? marks.indexOf(this.markRef) : 0;
    // (Its companion went home, or a brawl handed it only its foe: back to the first.)
    if (i < 0) i = 0;
    const s = this.brain.state;
    if (s !== 'windup' && s !== 'attack') i = pickMark(this.pos.x, this.pos.z, marks, i, this.brain.p.aggroRange, !!this.def.boss, MARK_MARGIN, heroDown);
    this.markRef = i > 0 ? marks[i] : null;
    return marks[i];
  }

  /** Where a flyer holds itself: over the ground (or the void's floor) and the hero, by its `flyAbove` margin. */
  private flyHeight(playerY: number): number {
    const ground = Math.max(this.world.heightAt(this.pos.x, this.pos.z, this.pos.y), this.def.floatAt ?? -Infinity);
    return Math.max(ground, playerY) + (this.def.flyAbove ?? 0);
  }

  /**
   * True when a step from where its feet are (`feet`, on ground `from`) to (x, z) climbs no wall and drops off no ledge
   * (ground walkers never climb onto roofs).
   */
  private walkable(x: number, z: number, feet = this.pos.y - this.def.hover, from = this.world.heightAt(this.pos.x, this.pos.z, feet)): boolean {
    const rise = this.world.heightAt(x, z, feet) - from;
    return rise < STEP_UP && rise > -(2.5 + (this.def.boss ? 2 : 0));
  }

  /** The highest surface at (x, z) within a step of its feet: what it stands on when a solid grows up through it. */
  private floorUnder(x: number, z: number, feet: number): number {
    return this.world.heightAt(x, z, undefined, undefined, feet + STEP_UP);
  }

  /** The nearest spot out of a solid that grew up under it (rings of 8 directions, 0.5 m apart, up to 4 m), or null. */
  private stepOut(feet: number, floor: number): { x: number; z: number } | null {
    for (let r = 0.5; r <= 4; r += 0.5) for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = this.pos.x + Math.cos(a) * r, z = this.pos.z + Math.sin(a) * r;
      const h = this.world.heightAt(x, z, feet);
      if (h - floor < STEP_UP && h - floor > -2.5) return { x, z };
    }
    return null;
  }

  /** Nudged aside by (dx, dz) as a pack parts (separate): never into a wall, off a drop, or out of its ground. */
  shove(dx: number, dz: number): void {
    const nx = this.pos.x + dx;
    const nz = this.pos.z + dz;
    if (Math.hypot(nx - this.spawn.x, nz - this.spawn.z) > this.territory) return;
    if (!this.def.flying && !this.walkable(nx, nz)) return;
    this.pos.x = nx;
    this.pos.z = nz;
  }

  /** Moves to (nx, nz) unless a wall or a drop is in the way (ground walkers never climb onto roofs), then settles. */
  private stepTo(nx: number, nz: number, dt: number, flyAt: number | null): void {
    // (Kept in its water, the Lake Lurker in his pond: it goes along the edge, never out over the bank.)
    const pen = this.def.keepIn;
    if (pen) {
      [nx, nz] = penStep(pen, this.pos.x, this.pos.z, nx, nz, Math.max(0.05, this.def.speed * dt));
    }
    // On the legs it has left (one: only in the air of each hop; none and no arms: only as it lunges), whichever way
    // it is going: chasing, patrolling or walking home. A knock still carries it.
    {
      const mdx = nx - this.pos.x, mdz = nz - this.pos.z;
      const moving = Math.hypot(mdx, mdz) > 1e-4 * Math.max(1, dt * 60);
      const k = this.legTravel(dt, moving);
      if (k !== 1 && Math.hypot(this.knock.x, this.knock.z) < 0.5) { nx = this.pos.x + mdx * k; nz = this.pos.z + mdz * k; }
    }
    const feet = this.pos.y - this.def.hover;
    let gNow = this.world.heightAt(this.pos.x, this.pos.z, feet);
    // Something tall sprang up under it (an Overgrowth trunk, a stone wall, a fungus slice): never lifted onto it
    // (the playtest of 2026-11-21: a skeleton stood on Orlan's head); it stands on what was there and steps out sideways.
    const inside = gNow;
    const buried = !this.def.flying && gNow > feet + STEP_UP;
    let out: { x: number; z: number } | null = null;
    if (buried) {
      gNow = this.floorUnder(this.pos.x, this.pos.z, feet);
      out = this.stepOut(feet, gNow);
      if (out) { nx = out.x; nz = out.z; }
    }
    // Still inside it (no way out within reach): it may move through what buried it, never into anything taller
    // (a wall beside it) nor off a drop (the review of 2026-11-21).
    const ok = buried && !out
      ? (x: number, z: number) => {
        const f = this.floorUnder(x, z, feet);
        return this.world.heightAt(x, z, feet) <= inside + 0.01 && f - gNow < STEP_UP && f - gNow > -2.5;
      }
      : (x: number, z: number) => this.walkable(x, z, feet, gNow);
    if (this.def.flying || out || ok(nx, nz)) {
      this.pos.x = nx;
      this.pos.z = nz;
    } else {
      // Something in the way (a trunk, a wall, a drop): steer around it instead of pushing into it.
      const dx = nx - this.pos.x;
      const dz = nz - this.pos.z;
      for (const a of [0.7, -0.7, 1.4, -1.4]) {
        const c = Math.cos(a);
        const sn = Math.sin(a);
        const tx = this.pos.x + (dx * c - dz * sn) * 0.9;
        const tz = this.pos.z + (dx * sn + dz * c) * 0.9;
        if (ok(tx, tz)) { this.pos.x = tx; this.pos.z = tz; break; }
      }
    }
    const decay = Math.exp(-KNOCK_DECAY * dt);
    this.knock.x *= decay;
    this.knock.z *= decay;
    // (A breath, not a flight: as much as a fifth of the hover, so the Frog God's belly never dips into the floor.)
    const bob = this.def.hover > 0 ? Math.sin(this.time * 2.4) * Math.min(0.25, this.def.hover * 0.2) : 0;
    let under = this.world.heightAt(this.pos.x, this.pos.z, feet);
    if (!this.def.flying && under > feet + STEP_UP) under = this.floorUnder(this.pos.x, this.pos.z, feet);
    const lurk = this.def.lurk ? lurkLevel(this.def, this.brain.state !== 'idle' || this.returning, under) : null;
    const groundY = lurk ?? Math.max(under, this.def.floatAt ?? -Infinity);
    // A dive: a flyer's breath and charge are delivered low, at the hero's level, and then it climbs back.
    const move = this.currentAttack?.kind;
    if (this.def.flying && (move === 'breath' || move === 'charge') && (this.state === 'windup' || this.state === 'attack')) this.dive = 1.5;
    else this.dive = Math.max(0, this.dive - dt);
    const targetY = this.dive > 0 ? Math.max(groundY, this.heroY) + 3 : (flyAt ?? groundY) + this.def.hover + bob;
    // (A lurker glides up from the bed and sinks back slowly, as a crocodile does; on land it walks the ground.)
    const rate = this.dive > 0 ? 5 : this.def.flying ? 2 : lurk !== null && under < (this.def.floatAt ?? -Infinity) ? 1.6 : 12;
    this.pos.y += (targetY - this.pos.y) * Math.min(1, dt * rate);
  }

  /** Walks back to the spawn point, ignoring the player, healing as it goes. */
  private walkHome(dt: number): EnemyAction {
    const hx = this.spawn.x - this.pos.x;
    const hz = this.spawn.z - this.pos.z;
    const d = Math.hypot(hx, hz);
    this.hp = Math.min(this.def.maxHp * this.hpScale, this.hp + this.def.maxHp * this.hpScale * 0.25 * dt);
    this.aura = null;
    if (d < 1.2 || this.def.speed <= 0) {
      this.returning = false;
      this.hp = this.def.maxHp * this.hpScale;
      this.brain.state = 'idle';
      return null;
    }
    this.yaw = Math.atan2(hz, hx);
    const v = Math.max(this.def.speed, 2) * 1.15;
    const step = Math.min(d, v * dt);
    const nx = this.pos.x + (hx / d) * step;
    const nz = this.pos.z + (hz / d) * step;
    const before = { x: this.pos.x, z: this.pos.z };
    this.stepTo(nx, nz, dt, this.def.flying && this.def.flyAbove ? this.flyHeight(-Infinity) : null);
    // Stuck behind something on the way home: just appear back at the spot.
    if (this.pos.x === before.x && this.pos.z === before.z) { this.pos.x = this.spawn.x; this.pos.z = this.spawn.z; }
    return null;
  }

  /**
   * A rune circle `r` metres round opened over (cx, cz): now and then (DODGE_CHANCE) a mob inside jumps clear of it,
   * out from its middle, before the spell lands. Bosses, flyers, the rooted, and the dazed or downed never do.
   */
  dodge(cx: number, cz: number, r: number, rnd: () => number = Math.random): boolean {
    const d = this.def;
    if (!this.alive || d.boss || d.flying || d.speed <= 0 || this.seatedNow || this.held || this.thrown || this.downT >= 0 || this.status.stun > 0) return false;
    if (rnd() >= DODGE_CHANCE) return false;
    let dx = this.pos.x - cx, dz = this.pos.z - cz;
    let l = Math.hypot(dx, dz);
    if (l < 0.05) { const a = rnd() * Math.PI * 2; dx = Math.cos(a); dz = Math.sin(a); l = 1; }
    // Enough of a shove to carry it past the edge (the knock decays over about half a second).
    const push = Math.min(16, 6 + (r - Math.min(r, l)) * 3);
    this.knock.x += (dx / l) * push;
    this.knock.z += (dz / l) * push;
    this.leap(0.4, 0.7);
    return true;
  }

  /** On the ground after a heavy blow. */
  get downed(): boolean { return this.downT >= 0; }

  takeDamage(amount: number, kb: { x: number; z: number }, strength: number): boolean {
    if (!this.alive) return false;
    // Hit: a neutral mob turns on you (passive flyers never fight back), a seated one jumps up at once.
    if (this.def.neutral && !this.def.passive && !this.provoked) { this.provoked = true; if (this.brain.state === 'idle') { this.brain.state = 'chase'; this.brain.stateTime = 0; } }
    if (this.seatedNow) { this.seatedNow = false; this.rising = STAND_UP * 0.6; this.brain.state = 'chase'; this.brain.stateTime = 0; }
    this.hp -= amount;
    this.knock.x += kb.x * strength;
    this.knock.z += kb.z * strength;
    this.flashLeft = 0.09;
    // Flinch: every hit for small mobs; bosses only now and then, so their attacks are not interrupted constantly.
    if (!this.def.boss || this.time - this.lastFlinch > 3) { this.wantFlinch = true; this.flinch = 1; this.lastFlinch = this.time; }
    // A heavy blow puts a small mob on the ground, away from the blow (not again while it is down).
    if (this.hp > 0 && this.downT < 0 && !this.seatedNow && canKnockDown({ ...this.def, height: this.def.height * (this.def.scale ?? 1) }, strength)) {
      this.downT = 0;
      this.downK = { x: kb.x, z: kb.z };
      this.afflict('stun', KNOCKDOWN_S);
    }
    if (this.hp <= 0) {
      this.hp = 0;
      // Killed on the ground: stood back up for its own death fall (the clip or the topple), never tipped past flat.
      if (this.downT >= 0) { this.downT = -1; this.object.rotation.x = 0; this.object.rotation.z = 0; }
      this.returning = false;
      this.brain.kill();
      this.deadFor = 0;
      Object.assign(this.status, { stun: 0, confuse: 0, brawl: 0, slow: 0, slowBy: 1 });
      this.brawlTarget = null;
      if (this.halo) for (const g of this.halo) g.visible = false;
      return true;
    }
    return false;
  }

  /**
   * A guest's own blow on the host's mob: felt here at once (never a kill: the host says when it dies). The bar holds
   * what was felt while the host's snapshots still show the health it had when the first of these hits landed, for at
   * most HIT_HOLD from that first hit, so it does not jump back up and down with every hit (the playtest of 2026-11-25).
   */
  predictHit(amount: number, kb: { x: number; z: number } = { x: 0, z: 0 }): void {
    const took = Math.max(0, Math.min(amount, this.hp - 1));
    // (No snapshot yet: the health it has here is the host's last word.)
    if (!Number.isFinite(this.hostHp)) this.hostHp = this.hp;
    if (this.heldFor <= 0) { this.heldFrom = this.hostHp; this.heldDmg = 0; this.heldFor = HIT_HOLD; }
    this.takeDamage(took, kb, 0);
    this.heldDmg += took;
  }

  /** The health the host's snapshots last gave this mob (a guest's own guesses aside). */
  hostHp = Infinity;
  /** The hold on a guest's own hits: the host's health when the first landed, the damage felt since, time left. */
  private heldFrom = Infinity;
  private heldDmg = 0;
  private heldFor = 0;

  private letGo(): void {
    this.heldFor = 0;
    this.heldDmg = 0;
  }


  /** Guest: how long the host has said this mob is dead while it lives here (netDrive). */
  private hostDead = 0;

  /**
   * Guest: dead as the host has long had it, with no fall, no heap and no loot (those were the kill's to show, and it
   * was told before this player came). Past its death's hold, so the body burns away at once as any body does at the
   * end; it stands again with the host's.
   */
  private goneBefore(): void {
    this.letGo();
    this.hp = 0;
    this.hostHp = 0;
    this.hostDead = 0;
    this.returning = false;
    this.brain.kill();
    this.deadFor = GONE_DEAD_FOR;
    Object.assign(this.status, { stun: 0, confuse: 0, brawl: 0, slow: 0, slowBy: 1 });
    this.brawlTarget = null;
    if (this.halo) for (const g of this.halo) g.visible = false;
  }
  /**
   * Multiplayer, on a guest: the host's mob as its snapshot says (already interpolated): where, facing, what its brain
   * is doing, its health and aura. Death comes by the host's kill message (CombatSystem.netKilled), so a body never
   * dies of a snapshot; a living snapshot of a dead body is its respawn.
   */
  netDrive(x: number, y: number, z: number, yaw: number, state: EnemyState, hp: number, aura: Aura | null, carried: boolean, dt: number): void {
    this.time += dt;
    this.flashLeft = Math.max(0, this.flashLeft - dt);
    if (!this.alive) {
      this.letGo();
      this.deadFor += dt;
      if (state !== 'dead' && this.deadFor > 1.5) { this.respawn(); this.hp = hp; this.hostHp = hp; }
      return;
    }
    // The host has had it dead a while and no kill was told here: it fell before this player joined (a kill is told
    // once, to those in the session then). Dead here too, its body burning away: until this the joiner kept a copy
    // that stood where it was and could not be killed (the host ignores blows on its dead). The co-op probe of
    // 2026-12-25 (scripts/perf/play/coop-r11.mjs): a third player joining saw five typos the host had cut down.
    if (state === 'dead') {
      this.hostDead += dt;
      if (this.hostDead > HOST_DEAD_S) { this.goneBefore(); return; }
    } else this.hostDead = 0;
    this.pos.x = x; this.pos.y = y; this.pos.z = z;
    this.yaw = yaw;
    this.held = carried;
    if (state !== 'dead' && state !== this.brain.state) { this.brain.state = state; this.brain.stateTime = 0; }
    else this.brain.stateTime += dt;
    this.hostHp = hp;
    // (The host's word on our hits: its health has moved from where the hold began, or HIT_HOLD has passed.)
    if (this.heldFor > 0) {
      this.heldFor -= dt;
      if (hp !== this.heldFrom || this.heldFor <= 0) this.letGo();
    }
    const felt = this.heldFor > 0 ? Math.max(1, this.heldFrom - this.heldDmg) : Infinity;
    this.hp = Math.min(hp, felt, this.def.maxHp * this.hpScale * 4);
    this.aura = aura;
  }

  private respawn(): void {
    if (this.noRespawn) return;
    this.letGo();
    this.onRespawn?.(this);
    this.returning = false;
    this.provoked = false;
    this.seatedNow = false;
    this.rising = 0;
    // The bones were posed by hand: put them back before the clips take over (the mixer only rewrites changes).
    if (this.heap) for (const x of this.heap.bones) x.b.quaternion.copy(x.from);
    this.heap = null;
    this.unpose();
    this.crawlT = -1;
    this.stanceLift = 0;
    this.stanceRoot = false;
    this.brain.p.attackRange = this.def.brain.attackRange;
    this.toppleT = -1;
    this.downT = -1;
    this.yeet = null;
    this.held = false;
    // (Eaten by a black hole before: whole again, and seen.)
    if (this.swallow >= 0) { this.swallow = -1; this.object.scale.setScalar(this.def.scale ?? 1); this.object.visible = true; }
    this.thrown = null;
    this.tauntT = 0;
    this.object.rotation.x = 0;
    this.object.rotation.z = 0;
    this.oneShot = null;
    this.wantFlinch = false;
    this.lunge = this.flinch = 0;
    if (this.model) { this.model.root.rotation.set(0, 0, 0); this.model.root.position.set(0, this.eyePivot ? -this.eyePivot.position.y : 0, 0); }
    this.bubble?.reset();
    this.hopT = -1;
    this.hp = this.def.maxHp * this.hpScale;
    this.aura = null;
    this.defDown = { amount: 0, left: 0 };
    this.pos.x = this.spawn.x;
    this.pos.z = this.spawn.z;
    this.knock.x = this.knock.z = 0;
    this.shrinkFrom = -1;
    // Whole again: the dissolve back to 0 (the patch stays on its materials for the next death), its shadow back.
    if (this.dissolve) {
      for (const u of this.dissolve.amounts) u.value = 0;
      for (const o of this.dissolve.shadows) o.castShadow = true;
      this.dissolve = null;
    }
    this.markRef = null;
    this.brain.state = 'idle';
    this.brain.stateTime = 0;
    this.lastState = 'idle';
    this.object.visible = true;
    this.object.scale.setScalar(this.model || this.bubble ? 1 : this.def.scale ?? 1);
    this.model?.play('idle');
  }

  /** A hero fell in front of it: it dances a few seconds (a biped with the shared emotes; others take no notice). */
  taunt(seconds: number): void {
    if (this.alive && !this.def.boss) this.tauntT = seconds;
  }

  /**
   * Killed by an overkill (game/Hype.isOverkill): launched up and away along (dirX, dirZ), spinning, to land on its
   * side and burn away there. Bosses, flyers, the rooted and the seated stay put.
   */
  launchFrom(dirX: number, dirZ: number): boolean {
    const d = this.def;
    if (this.alive || d.boss || d.flying || this.seatedNow || d.speed <= 0 || d.body || d.eye || d.floatAt !== undefined) return false;
    this.yeet = launch(dirX, dirZ, Math.max(1, d.height * (d.scale ?? 1) / 2));
    return true;
  }

  /** Per-frame visuals. */
  /** `far`: beyond animation range, so the skeleton holds its pose (state, position and shrink still update). */
  /** `hold`: one of a horde off its turn this frame (Typos.animStride): its bones and its lean stay as they are. */
  animate(dt: number, far = false, hold = false): void {
    if (this.hopT >= 0) { this.hopT += dt; if (this.hopT >= this.hopLen) this.hopT = -1; }
    if (this.tauntT > 0) this.tauntT = Math.max(0, this.tauntT - dt);
    this.animateGems(dt);
    if (this.octo && this.alive) {
      const moved = dt > 0 ? Math.hypot(this.pos.x - this.octoPrev.x, this.pos.z - this.octoPrev.z) / dt : 0;
      this.octoPrev.x = this.pos.x; this.octoPrev.z = this.pos.z;
      // (His body turned first: his arms are laid in its own space, and solved against last frame's turn they were
      // drawn a frame's turn ahead of whom they held, most of a metre at the end of a swing: the review of 2026-12-26.)
      this.object.rotation.y = yawToRotation(this.yaw);
      this.octo.drive(dt, { state: this.brain.state, attack: this.currentAttack?.kind ?? null, mark: this.markAt, moving: moved > 0.5, ground: this.world.heightAt(this.pos.x, this.pos.z, this.pos.y), groundAt: this.groundAt, hold: this.holding });
    }
    // Blown away by an overkill: the arc, tumbling, until it lands (Yeet.ts).
    if (this.yeet && !this.alive) {
      yeetStep(this.yeet, this.pos, dt, (x, z) => this.world.heightAt(x, z, this.pos.y + 1));
      // In the air it tumbles; landed, it lies on its back or front, whichever way it was turning.
      this.object.rotation.x = this.yeet.landed ? Math.sign(this.yeet.spin) * Math.PI / 2 : this.yeet.angle;
    }
    // Out of the grave: up through the ground fast at first, slowing as the feet come out.
    const sink = this.graveRise > 0 ? -1.9 * Math.pow(this.graveRise / this.graveRiseLen, 1.6) : 0;
    // A scene's crouch or lie (script.dy): only the drawn body sinks (here, so a guest's copy of the host's mob does
    // too); its place in the world, what it stands on and where a blow finds it, stays on the ground.
    const dyTo = this.alive && !this.held && !this.thrown ? this.script?.dy ?? 0 : 0;
    if (this.scriptDy !== dyTo) {
      this.scriptDy += (dyTo - this.scriptDy) * Math.min(1, dt * SCRIPT_EASE);
      if (Math.abs(dyTo - this.scriptDy) < 1e-3) this.scriptDy = dyTo;
    }
    this.object.position.set(this.pos.x, this.pos.y + this.hopLift + sink + (this.alive ? this.stanceLift : 0) + this.scriptDy, this.pos.z);
    this.flashLeft = Math.max(0, this.flashLeft - dt);
    if (this.bubble) { this.animateBubble(dt); return; }
    if (this.model) {
      // Alight (Typos.burning: a flammable body under the blood aura, on every screen; one that fell burning stays
      // burnt): an orange glow that flickers, its own colours going to char. Uniforms only: no shader is rebuilt.
      const alight = !!this.def.flammable && (burning(this) || (!this.alive && this.burnT > 0));
      const was = this.burnT > 0;
      this.burnT = alight ? this.burnT + dt : 0;
      const glow = alight ? burnGlow(this.burnT, this.id) : 0;
      for (const m of this.model.materials) {
        if (this.flashLeft > 0) { m.emissive.set(PALETTE.moon); m.emissiveIntensity = hitFlash(m.color); }
        else if (alight) { m.emissive.setHex(BURN_LOOK.color); m.emissiveIntensity = glow; }
        else { m.emissive.set(m.userData.baseEmissive as number); m.emissiveIntensity = m.userData.baseIntensity as number; }
        if (alight) m.color.setHex((m.userData.ownColor ??= m.color.getHex()) as number).lerp(_char, burnChar(this.burnT));
        else if (was && m.userData.ownColor !== undefined) m.color.setHex(m.userData.ownColor as number);
      }
    }
    // How fast and which way the body is actually travelling (drives the gait, not the intended speed).
    const mx = this.pos.x - this.lastX;
    const mz = this.pos.z - this.lastZ;
    this.lastX = this.pos.x;
    this.lastZ = this.pos.z;
    const inst = dt > 0 ? Math.hypot(mx, mz) / dt : 0;
    this.groundSpeed += (Math.min(inst, 30) - this.groundSpeed) * Math.min(1, dt * 8);
    if (inst > 0.05) { this.moveDirX = mx; this.moveDirZ = mz; }
    const yawRate = Math.atan2(Math.sin(this.yaw - this.lastYaw), Math.cos(this.yaw - this.lastYaw)) / Math.max(dt, 1e-4);
    this.lastYaw = this.yaw;

    const st: EnemyState = !this.alive ? 'dead' : this.returning ? 'chase' : this.brain.state;
    const m = this.model;
    const entered = st !== this.lastState;
    if (entered) this.stateClock = 0;
    this.stateClock += dt;
    if (entered && st === 'attack') { this.lunge = 1; if (this.def.stomp) this.onStomp?.(this.pos.x, this.pos.y, this.pos.z); }
    if (m && m.hasClips) this.driveClips(m, st, entered);
    this.lastState = st;
    if (!this.alive) {
      if (this.heap) this.fallApart(dt);
      else if (this.toppleT >= 0) this.toppleOver(dt);
      // Hold the corpse while the death clip runs (or a short beat without one: the topple; a heap lies a while), then
      // it burns away.
      const clipRunning = !!m && m.playing === 'death' && !m.finished && this.deadFor < DEATH_HOLD_MAX;
      const hold = clipRunning || this.deadFor < (this.heap ? HEAP_HOLD : DEATH_HOLD);
      if (m) this.burnAway(m, hold, dt);
      else {
        // A marker standing in for a model not made yet shrinks away instead, once the hold ends.
        if (!hold && this.shrinkFrom < 0) this.shrinkFrom = this.deadFor;
        const s = hold ? 1 : Math.max(0, 1 - (this.deadFor - Math.max(DEATH_HOLD, this.shrinkFrom)) * 2.2);
        this.object.scale.setScalar(s * (this.def.scale ?? 1));
        this.object.visible = s > 0;
      }
      if (m && !m.hasClips) this.driveStatic(m, st, dt, yawRate);
      if (m) this.flapWings(m, dt);
      if (!far && !this.heap) m?.update(dt);
      // Swallowed by a black hole: what the hole left of it, and nothing once it is gone (review: the burn showed it).
      if (this.swallow >= 0) { this.object.scale.setScalar(this.swallow * (this.def.scale ?? 1)); this.object.visible = this.swallow > 0.05; }
      return;
    }
    this.object.rotation.y = yawToRotation(this.yaw);
    // On the ground the body tips with the slope and leans into turns, as the heroes do (SlopeLean); a wader, a
    // seated or rooted giant and anything in the air stay upright. The samples straddle the body (a big one reads the
    // ground under its whole footprint) and a giant tips less. Off screen (`far`) the last lean is kept.
    if (!far && !hold) {
      const grounded = !this.def.flying && !this.def.seated && this.def.speed > 0 && this.def.floatAt === undefined && !this.def.body && !this.def.eye && this.hopT < 0;
      let target: Lean | null = null;
      if (grounded) {
        const s = Math.max(0.6, this.def.bodyRadius * 0.8);
        const y0 = this.pos.y + 0.5;
        const gx = (this.world.heightAt(this.pos.x + s, this.pos.z, y0) - this.world.heightAt(this.pos.x - s, this.pos.z, y0)) / (2 * s);
        const gz = (this.world.heightAt(this.pos.x, this.pos.z + s, y0) - this.world.heightAt(this.pos.x, this.pos.z - s, y0)) / (2 * s);
        const big = Math.min(1, Math.max(0.3, 4 / Math.max(1, this.def.height)));
        if (Math.hypot(gx, gz) < 1) target = slopeTarget(gx, gz, this.yaw, yawRate, this.groundSpeed, this.leanTarget, big);
      }
      easeLean(this.lean, target, dt);
      this.object.rotation.order = 'YXZ';
      this.object.rotation.x = this.lean.pitch;
      this.object.rotation.z = this.lean.roll;
    }
    // Hanging from a fist it kicks and squirms; in the air it tumbles end over end.
    // (The swing from its grip, plus a kick and a squirm of its own.)
    if (this.held) applyHeldTilt(this.object.rotation, (this.swing?.x ?? 0) + Math.sin(this.time * 9) * 0.12, (this.swing?.z ?? 0) + Math.sin(this.time * 6.5) * 0.08);
    else if (this.thrown) this.object.rotation.x = this.thrown.angle;
    else if (this.downT >= 0) {
      // Knocked down: over about its feet along the blow, lying, back up (Knockdown.ts).
      this.downT += dt;
      const tilt = knockdownTilt(this.downT, KNOCKDOWN_S);
      const l = knockdownLean(this.downK.x, this.downK.z, yawToRotation(this.yaw), tilt);
      this.object.rotation.order = 'YXZ';
      this.object.rotation.x = l.pitch;
      this.object.rotation.z = l.roll;
      if (this.downT >= KNOCKDOWN_S) this.downT = -1;
    }
    if (!m) { this.placeholder?.update(dt); return; }
    if (this.def.stomp && st === 'chase' && this.groundSpeed > 0.4) {
      const prev = this.stepPhase;
      this.stepPhase += dt * (Math.PI * this.groundSpeed) / (this.def.height * 0.45);
      if (Math.floor(prev / Math.PI) !== Math.floor(this.stepPhase / Math.PI)) this.onStomp?.(this.pos.x, this.pos.y, this.pos.z);
    }
    if (!m.hasClips) this.driveStatic(m, st, dt, yawRate);
    else {
      // Dazed: swaying on its feet.
      const daze = this.status.stun > 0 ? Math.sin(this.time * 5) * 0.09 : 0;
      // On one leg it leans over the one it stands on (its left is the model's +x: a roll the other way).
      const lean = this.alive && gaitOf(this.lost) === 'hop' ? (this.lost.has('leftLeg') ? HOP.lean : -HOP.lean) : 0;
      m.root.rotation.z += (daze + lean - m.root.rotation.z) * Math.min(1, dt * 8);
    }
    if (!far) this.flapWings(m, dt);
    // (Far bodies still tick about once a second, so they hold a real clip pose, never the bind pose: a body whose
    // clips stand lower than its bind pose would float there.)
    // Worn out under 30 %: bent over at the spine (restored before the mixer, so it never piles up).
    if (this.hunched) { this.hunched.bone.quaternion.copy(this.hunched.q); this.hunched = null; }
    this.unpose();
    if (far) { if ((this.farAnim += dt) > 1) { m.update(this.farAnim * this.pace); this.farAnim = 0; } }
    // (One of a horde off its turn: its bones stay, and its clip is owed the time until its next.)
    else if (hold) this.animDebt += dt * this.pace;
    else { m.update(dt * this.pace + this.animDebt); this.animDebt = 0; }
    // A torn-off part stays gone whatever the clip does (set, not turned: nothing piles up across frames).
    for (const b of this.severed) b.scale.setScalar(1e-4);
    const hunch = this.alive && !far ? weakness(this.hp / (this.def.maxHp * this.hpScale)).hunch : 0;
    if (hunch > 0) {
      const spine = m.bone(/spine1?$/i);
      if (spine) {
        this.hunched = { bone: spine, q: spine.quaternion.clone() };
        // Forward about the body's side axis, with a slow heavy breath.
        _hq.setFromAxisAngle(_hx, hunch * (1 + Math.sin(this.time * 2.4) * 0.12));
        spine.quaternion.multiply(_hq);
      }
    }
    if (!far) this.stance(m, dt, st);
    this.lunge = Math.max(0, this.lunge - dt * 2.8);
    this.flinch = Math.max(0, this.flinch - dt * 4);
    this.animateHalo(m.height);
  }

  /** Puts back the bones the stance aimed last frame. */
  private unpose(): void {
    for (let i = this.posedN - 1; i >= 0; i--) this.posed[i].bone.quaternion.copy(this.posed[i].q);
    this.posedN = 0;
  }

  /**
   * Turns `bone` so it points from itself to `child` along (f, u, l): forward, up and its left in the body's frame (the
   * way it faces, world up). Axis-free, so it works on any rig; recorded for unpose.
   */
  private aimBone(bone: Object3D | null, child: Object3D | null, d: readonly [number, number, number], w = 1): void {
    if (!bone || !child || !bone.parent) return;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    _st.set(c * d[0] + s * d[2], d[1], s * d[0] - c * d[2]).normalize();
    bone.getWorldPosition(_sa);
    child.getWorldPosition(_sb);
    _sb.sub(_sa);
    if (_sb.lengthSq() < 1e-10) return;
    _sb.normalize();
    let rec = this.posed[this.posedN];
    if (!rec) { rec = { bone, q: new Quaternion() }; this.posed.push(rec); }
    rec.bone = bone;
    rec.q.copy(bone.quaternion);
    this.posedN++;
    _sq.setFromUnitVectors(_sb, _st);
    if (w < 1) _sq.slerp(_ident, 1 - w);
    bone.getWorldQuaternion(_sw);
    _sq.multiply(_sw);
    bone.parent.getWorldQuaternion(_sp).invert();
    bone.quaternion.copy(_sp.multiply(_sq));
    bone.updateMatrixWorld(true);
  }

  /**
   * How much of its pace it travels this moment on the legs it has left: on one, only while in the air of a hop (and at
   * the hop's own pace); worming along with no arms or legs, only as it lunges. Advances the hop.
   */
  private legTravel(dt: number, moving: boolean): number {
    if (!this.alive || this.held || this.thrown || this.def.flying) return 1;
    const gait = gaitOf(this.lost);
    if (gait === 'hop') {
      // Standing, it balances, with a small hop now and then to stay up.
      if (!moving && this.hopU === 0 && (this.hopIdle += dt) > HOP.balance) { this.hopIdle = 0; this.hopU = 1e-3; }
      if (moving || this.hopU > 0) {
        this.hopU += dt / HOP.cycle;
        if (this.hopU >= 1) this.hopU = moving ? this.hopU - 1 : 0;
      }
      return moving ? Math.min(1, hopSpeed() / Math.max(0.1, this.def.speed)) * hopPose(this.hopU).travel : 0;
    }
    if (gait === 'crawl' && attackOf(this.lost) === 'bite') return wriggle(this.limbPhase).travel;
    return 1;
  }

  /**
   * Getting about on the legs it has left (Stance.ts): on one it hops along, leaning over it, the stump's thigh lifted;
   * on none it falls onto its front and drags itself with its arms, rearing up to strike with one. Rigged bodies only.
   */
  private stance(m: ModelRig, dt: number, st: EnemyState): void {
    const gait = this.alive && !this.held && !this.thrown && this.downT < 0 && !this.def.flying ? gaitOf(this.lost) : 'walk';
    if (gait !== 'crawl') {
      if (this.stanceRoot) { m.root.rotation.x = 0; m.root.position.z = 0; m.root.position.y = this.eyePivot ? -this.eyePivot.position.y : 0; this.stanceRoot = false; }
      if (this.alive) this.crawlT = -1;
      this.brain.p.attackRange = this.def.brain.attackRange;
    }
    const strikeSt = st === 'windup' ? 'windup' : st === 'attack' ? 'attack' : null;
    const strikeK = strikeSt === 'windup' ? Math.min(1, this.stateClock / 0.35) : strikeSt === 'attack' ? Math.min(1, this.stateClock / 0.12) : 0;
    const attack = this.alive ? attackOf(this.lost) : 'arm';
    if (gait === 'walk' && !(attack === 'kick' && strikeSt)) {
      if (this.stanceRoot) { m.root.rotation.x = 0; this.stanceRoot = false; }
      this.stanceLift = 0;
      return;
    }
    const b = this.stanceBones ??= {
      arm: [m.bone(/leftarm$/i), m.bone(/rightarm$/i)], fore: [m.bone(/leftforearm$/i), m.bone(/rightforearm$/i)], hand: [m.bone(/lefthand$/i), m.bone(/righthand$/i)],
      up: [m.bone(/leftupleg$/i), m.bone(/rightupleg$/i)], leg: [m.bone(/leftleg$/i), m.bone(/rightleg$/i)], foot: [m.bone(/leftfoot$/i), m.bone(/rightfoot$/i)],
      head: m.bone(/head$/i), top: m.bone(/headtop/i),
    };
    const sides = [1, -1] as const;
    if (gait === 'walk') {
      // No arms: it kicks, its right leg chambered high and snapped out at the hero, leaning back to balance it.
      const kick = kickLeg(strikeSt!, strikeK);
      const i = this.lost.has('rightLeg') ? 0 : 1;
      this.aimBone(b.up[i], b.leg[i], [kick.thigh[0], kick.thigh[1], kick.thigh[2] * sides[i]]);
      this.aimBone(b.leg[i], b.foot[i], kick.shin);
      m.root.rotation.x = kick.lean;
      this.stanceRoot = true;
      this.stanceLift = 0;
      return;
    }
    if (gait === 'hop') {
      // A real one-legged hop (Stance.hopPose): sink, drive up, a short flight, a landing that gives at the knee.
      const pose = hopPose(this.hopU);
      this.stanceLift = pose.lift;
      // An armless one rears back and butts with its head and chest instead of swinging.
      const butt = attack === 'butt' && strikeSt ? (strikeSt === 'windup' ? -0.25 * strikeK : -0.25 + 0.85 * strikeK) : 0;
      m.root.rotation.x = pose.pitch * 0.6 + butt;
      this.stanceRoot = true;
      sides.forEach((sd, i) => {
        const lost = this.lost.has(i === 0 ? 'leftLeg' : 'rightLeg');
        // The stump's thigh lifted forward, swinging a little with the hop; the leg it stands on bends at the knee.
        if (lost) this.aimBone(b.up[i], b.leg[i], [0.55 + 0.15 * pose.arms, -0.8, 0.12 * sd]);
        else {
          this.aimBone(b.up[i], b.leg[i], [0.06 + 0.5 * pose.knee, -1, 0.07 * sd]);
          this.aimBone(b.leg[i], b.foot[i], [0.04 - 0.6 * pose.knee, -1, 0]);
        }
        // The arms swing for balance (back as it sinks, forward and up as it drives off), unless striking.
        if (strikeSt || this.lost.has(i === 0 ? 'leftArm' : 'rightArm')) return;
        const a = pose.arms;
        this.aimBone(b.arm[i], b.fore[i], [0.15 + 0.55 * a, -0.85 + 0.45 * Math.max(0, a), 0.38 * sd]);
        this.aimBone(b.fore[i], b.hand[i], [0.3 + 0.6 * a, -0.7 + 0.5 * Math.max(0, a), 0.2 * sd]);
      });
      return;
    }
    // Crawling. It falls first (onto its knees, then its front), with a clatter as it lands.
    const was = this.crawlT;
    this.crawlT = was < 0 ? 0 : was + dt;
    if (was < CRAWL.fall && this.crawlT >= CRAWL.fall) this.onCollapse?.(this.pos.x, this.pos.y, this.pos.z);
    this.brain.p.attackRange = Math.min(this.def.brain.attackRange, CRAWL.reach);
    const strike = strikeSt;
    const k = strikeK;
    // No arms either: it worms along on its ribs, heaving its chest up and throwing itself forward (Stance.wriggle).
    const worm = attack === 'bite' ? wriggle(this.limbPhase) : null;
    const pitch = crawlPitch(this.crawlT) - (strike ? CRAWL.rear * (strike === 'windup' ? k : 1 - k) : 0) - (worm && !strike ? worm.rear : 0);
    const fr = Math.min(1, pitch / CRAWL.pitch);
    const hipH = m.height * 0.53, shin = m.height * 0.26;
    const drop = shin * Math.min(1, (this.crawlT / 0.12) ** 2);
    m.root.rotation.x = pitch;
    m.root.position.y = (this.eyePivot ? -this.eyePivot.position.y : 0) - drop * (1 - fr) + (0.2 - hipH * Math.cos(pitch)) * fr;
    m.root.position.z = -hipH * Math.sin(pitch) * 0.7;
    this.stanceRoot = true;
    this.stanceLift = 0;
    this.object.updateMatrixWorld(true);
    // Each pull of an arm drags it half a stride; still, the arms rest reached out. (Worming: about a heave a second
    // while it moves, a slow breath when it lies still.)
    this.limbPhase += worm ? dt * (this.groundSpeed > 0.05 || this.brain.state === 'chase' ? 5.5 : 1.2) : dt * Math.PI * this.groundSpeed / CRAWL.stride;
    const striker = !this.lost.has('rightArm') ? 1 : 0;
    sides.forEach((sd, i) => {
      if (this.lost.has(i === 0 ? 'leftArm' : 'rightArm')) return;
      const a = crawlArm(this.limbPhase + (i ? Math.PI : 0), sd, i === striker ? strike : null, k);
      this.aimBone(b.arm[i], b.fore[i], a.upper);
      this.aimBone(b.fore[i], b.hand[i], a.fore);
      // The thighs drag behind.
      this.aimBone(b.up[i], b.leg[i], [-0.95, -0.15, 0.3 * sd]);
    });
    // Its head up, watching what it crawls at; with nothing else left it bites: the head rears back, then snaps down.
    if (worm && strike) this.aimBone(b.head, b.top, biteHead(strike, k), 1);
    else this.aimBone(b.head, b.top, [0.75, 0.66, 0], 0.8);
  }

  /**
   * A dead body with a model: its materials take the dissolve (CombatFx.patchDissolve) the moment it dies, so the
   * shader is built while it falls, not as it starts to burn; once `hold` is over it burns away over DISSOLVE seconds
   * from a noise edge in its element's colour (dissolveEdge), its shadow gone with it, one shock and a spray of sparks
   * as it starts (onDissolve); then it is hidden until it respawns.
   */
  private burnAway(m: ModelRig, hold: boolean, dt: number): void {
    let d = this.dissolve;
    if (!d) {
      const edge = dissolveEdge(this.def.element);
      const amounts: Array<{ value: number }> = [];
      // (The whole body: the held weapon in its hand too.)
      m.root.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          if (!(mat as MeshStandardMaterial).isMeshStandardMaterial) continue;
          const u = patchDissolve(mat as MeshStandardMaterial, edge);
          u.value = 0;
          amounts.push(u);
        }
      });
      d = this.dissolve = { amounts, k: 0, on: false, shadows: [] };
    }
    if (!d.on && !hold) {
      d.on = true;
      // (Its shadow would stay whole while the body burns: the depth pass knows nothing of the dissolve.)
      const shadows = d.shadows;
      m.root.traverse((o) => { if (o.castShadow) { o.castShadow = false; shadows.push(o); } });
      this.onDissolve?.();
    }
    if (!d.on) return;
    d.k = Math.min(1, d.k + dt / DISSOLVE);
    for (const u of d.amounts) u.value = d.k;
    this.object.visible = d.k < 1;
  }

  /** How far the body has burnt away (0..1; 0 while alive or still lying there). */
  get dissolved(): number {
    return this.dissolve?.on ? this.dissolve.k : 0;
  }

  /** A moonsap bubble: bobs in place, bounces along as it moves, stretches in a leap and squashes as it lands. */
  private animateBubble(dt: number): void {
    const b = this.bubble!;
    this.object.rotation.y = yawToRotation(this.yaw);
    if (!this.alive) {
      if (this.deadFor < 0.05) b.burst();
      b.update(dt, 0, 0, 0);
      this.object.visible = this.deadFor < 0.4;
      return;
    }
    const mx = this.pos.x - this.lastX;
    const mz = this.pos.z - this.lastZ;
    this.lastX = this.pos.x;
    this.lastZ = this.pos.z;
    const v = dt > 0 ? Math.hypot(mx, mz) / dt : 0;
    this.bob += dt * (3 + v * 2.5);
    const bounce = v > 0.4 && this.hopT < 0 ? Math.abs(Math.sin(this.bob)) * 0.35 : 0;
    let squash = Math.sin(this.bob * 0.5) * 0.06;
    if (this.hopT >= 0) { const k = this.hopT / this.hopLen; squash = k < 0.15 ? -0.5 + k * 4 : k > 0.85 ? -(k - 0.85) * 4 : 0.45; }
    else if (v > 0.4) squash = Math.cos(this.bob * 2) * 0.2;
    if (this.brain.state === 'windup') squash = -0.4 * Math.min(1, this.stateClock / 0.4);
    this.stateClock += dt;
    if (this.brain.state !== this.lastState) { this.stateClock = 0; this.lastState = this.brain.state; }
    b.update(dt, bounce, squash, this.flashLeft > 0 ? 1 : 0);
    this.animateHalo(this.def.height);
  }

  /** Lights circling the head: white stars when dazed, every colour when confused, red when it fights its own, lean when slowed. */
  private animateHalo(height: number): void {
    const s = this.status;
    const on = s.stun > 0 || s.confuse > 0 || s.brawl > 0 || s.slow > 0;
    if (!on && !this.halo) return;
    if (!this.halo) {
      this.halo = [];
      for (let i = 0; i < 4; i++) { const g = glowSprite(0xffffff, 0.3, 0.9, true); this.object.add(g); this.halo.push(g); }
    }
    const t = this.time;
    const r = Math.max(0.35, this.def.bodyRadius * 0.6);
    this.halo.forEach((g, i) => {
      g.visible = on;
      if (!on) return;
      const a = t * 3 + (i * Math.PI) / 2;
      g.position.set(Math.cos(a) * r, height + 0.25 + Math.sin(t * 4 + i) * 0.06, Math.sin(a) * r);
      const c = g.material.color;
      if (s.stun > 0) c.setHex(0xdfe6ff);
      else if (s.confuse > 0) c.setHSL((t * 0.6 + i / 4) % 1, 1, 0.6);
      else if (s.brawl > 0) c.setHex(0xff2a2a);
      else c.setHex(0xb36bff);
    });
  }

  /**
   * Clip choice for a rigged body. Attacks play the clip that suits the move, timed so its blow lands exactly when
   * the hit is dealt; the gait follows the real ground speed (walk or run, played faster or slower so the feet stay
   * planted, backwards when retreating); standing still shows the stance, never a walk in place.
   */
  /** Plays the `key` clip now, its blow landing in `seconds` (a move the combat system scripts itself). */
  strikeNow(key: string, seconds: number): void { this.wantSwing = { key, seconds }; }

  private driveClips(m: ModelRig, st: EnemyState, entered: boolean): void {
    if (entered && st === 'dead') {
      if (this.def.collapse && !this.yeet) { this.startHeap(m); return; }
      // No death clip (the log giant): the pose freezes where it is and the whole frame topples over (toppleOver).
      if (!m.play('death', true)) { m.holdAt(0); this.toppleT = 0; }
      this.oneShot = 'death';
      return;
    }
    if (st === 'dead') return;
    // Scripted by a scene: its clip, looped, whatever else the mob would be playing (a one-shot is started once and
    // holds its last frame); a clip this body lacks leaves it standing idle.
    const s = this.script;
    if (!s) this.scriptClip = '';
    else {
      this.oneShot = null;
      this.wantFlinch = false;
      if (!s.once) { this.scriptClip = ''; if (!m.play(s.clip)) m.play('idle'); }
      else if (this.scriptClip !== s.clip) { this.scriptClip = s.clip; if (!m.play(s.clip, true)) m.play('idle'); }
      return;
    }
    if (this.status.stun > 0) { m.play('idle', false, 0.35); this.oneShot = null; return; }
    if (this.seatedNow) { m.play('sit'); return; }
    // Gloating over a fallen hero: a little dance, when it is not swinging or on the move (models/Emotes.ts).
    if (this.tauntT > 0 && st !== 'windup' && st !== 'attack' && this.groundSpeed < 0.6 && m.play('dance')) return;
    if (this.rising > 0) { if (m.playing !== 'stand' && !m.play('stand', true, 1, STAND_UP)) m.play('idle'); return; }
    if (st !== 'windup') this.swung = false;
    if (this.wantSwing) {
      const w = this.wantSwing; this.wantSwing = null;
      if (m.playStrike(w.key, w.seconds)) { this.oneShot = 'attack'; this.swung = true; return; }
    }
    // (Or his body was not there when the wind-up began: a boss called up within his reach of the hero winds up in
    // his first step, his model a frame behind. He stood idle through it and the blow landed out of nothing. The
    // clip starts when the body does, timed to what is left of the wind-up.)
    if (st === 'windup' && (entered || !this.swung)) {
      this.swung = true;
      const windup = entered ? this.brain.p.windup : Math.max(0.05, this.brain.p.windup - this.brain.stateTime);
      for (const key of attackClips(this.currentAttack?.kind)) if (m.playStrike(key, windup)) { this.oneShot = 'attack'; return; }
    }
    if (this.wantFlinch) {
      this.wantFlinch = false;
      // Never during the wind-up (the blow is coming); the follow-through after the blow may be cut short.
      if (st !== 'windup' && st !== 'attack' && m.has('hit')) { m.play('hit', true, 1, 0.65); this.oneShot = 'hit'; return; }
    }
    // Let a swing or a flinch finish (a swing may give way once the body is on the move again).
    if (this.oneShot && !m.finished) {
      if (!(this.oneShot === 'hit' || (st === 'chase' && this.groundSpeed > 0.6))) return;
      if (this.oneShot === 'hit') return;
    }
    this.oneShot = null;
    if (st === 'windup' || st === 'attack') return;
    const v = this.groundSpeed;
    // (A slow walker's creep is still a walk: a typo shambles at 0.7 m/s, and at half that alight; never under 0.1.
    // A body that cannot walk at all keeps the full 0.35: knocked along, it stands, never a walk on the spot.)
    if (v < (this.def.speed > 0 ? Math.max(0.1, Math.min(0.35, this.def.speed * 0.3)) : 0.35)) {
      // Calm at home: the relaxed idle; facing the player: the combat stance.
      if (!(st === 'idle' && !this.returning && m.has('idle_02') && m.play('idle_02'))) m.play('idle');
      return;
    }
    // The gait whose natural pace is nearest the real one, matched exactly; the one it is in is held (Gait.ts).
    const gait = pickGait(['walk', 'run', 'walking', 'running'].map((key) => ({ key, rate: m.strideSpeed(key) })), v, this.gait);
    if (!gait) { m.play('idle'); return; }
    this.gait = gait.key;
    const best = gait.key;
    const bestScale = gait.scale;
    const fx = Math.cos(this.yaw);
    const fz = Math.sin(this.yaw);
    const len = Math.hypot(this.moveDirX, this.moveDirZ) || 1;
    const along = (this.moveDirX * fx + this.moveDirZ * fz) / len;
    const speed = Math.min(2.4, Math.max(0.45, bestScale)) * (along < -0.35 ? -1 : 1);
    m.play(best, false, speed);
  }

  /**
   * Death for a skeleton: the clip stops and the bones let go. The legs buckle and the hips drop, the spine slumps,
   * the arms and the skull flop loose, and the whole frame tips over onto the ground with a little bounce: a heap.
   */
  private startHeap(m: ModelRig): void {
    m.stopAll();
    m.root.updateWorldMatrix(true, true);
    const fq = m.frame.getWorldQuaternion(new Quaternion());
    const lat = new Vector3(1, 0, 0).applyQuaternion(fq);
    const fwd = new Vector3(0, 0, 1).applyQuaternion(fq);
    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const bones: Array<{ b: Object3D; from: Quaternion; to: Quaternion; delay: number }> = [];
    const add = (re: RegExp, axis: Vector3, angle: number, delay: number) => {
      const b = m.bone(re);
      if (b) bones.push({ b, from: b.quaternion.clone(), to: turnedAbout(b, axis, angle), delay });
    };
    add(/leftupleg$/i, lat, rand(-1.4, -0.9), 0);
    add(/rightupleg$/i, lat, rand(-1.4, -0.9), 0);
    add(/leftleg$/i, lat, rand(1.6, 2.2), 0);
    add(/rightleg$/i, lat, rand(1.6, 2.2), 0);
    add(/spine$/i, lat, rand(0.3, 0.6), 0.08);
    add(/spine1$/i, lat, rand(0.2, 0.5), 0.1);
    add(/spine2$/i, fwd, rand(-0.5, 0.5), 0.12);
    add(/neck$/i, new Vector3(rand(-1, 1), 0, rand(-1, 1)).normalize(), rand(0.6, 1.2), 0.2);
    add(/head$/i, new Vector3(rand(-1, 1), rand(-0.3, 0.3), rand(-1, 1)).normalize(), rand(0.8, 1.6), 0.25);
    for (const side of ['left', 'right']) {
      add(new RegExp(side + 'arm$', 'i'), new Vector3(rand(-1, 1), 0, rand(-1, 1)).normalize(), rand(0.8, 1.6), 0.15);
      add(new RegExp(side + 'forearm$', 'i'), new Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), rand(0.6, 1.4), 0.22);
      add(new RegExp(side + 'hand$', 'i'), new Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), rand(0.5, 1.2), 0.3);
    }
    // Tip over sideways or backwards, whichever way it was going.
    const a = Math.random() * Math.PI * 2;
    this.heap = { t: 0, bones, tipAxis: new Vector3(Math.cos(a), 0, Math.sin(a)), drop: m.height * 0.32 };
    this.onCollapse?.(this.pos.x, this.pos.y, this.pos.z);
  }

  private fallApart(dt: number): void {
    const h = this.heap!;
    const m = this.model;
    if (!m) return;
    h.t += dt;
    for (const x of h.bones) {
      const k = Math.min(1, Math.max(0, (h.t - x.delay) / 0.45));
      // Gravity: slow to start, fast at the end, a small rebound once it lands.
      const e = k < 1 ? k * k : 1;
      const settle = k >= 1 ? Math.max(0, 1 - (h.t - x.delay - 0.45) / 0.25) * 0.06 * Math.sin((h.t - x.delay) * 30) : 0;
      x.b.quaternion.slerpQuaternions(x.from, x.to, Math.min(1, e + settle));
    }
    // The frame sinks as the legs give, then topples about its feet onto the ground.
    const sink = Math.min(1, h.t / 0.35);
    const tip = Math.min(1, Math.max(0, (h.t - 0.2) / 0.5));
    const te = tip * tip;
    const bounce = tip >= 1 ? Math.exp(-(h.t - 0.7) * 9) * Math.sin((h.t - 0.7) * 28) * 0.06 : 0;
    // (Sunk while the legs give; lifted back as it tips, so the heap lies on the ground, not under it.)
    m.root.position.y = -h.drop * sink * sink * (1 - te) + 0.06 * te;
    m.root.quaternion.setFromAxisAngle(h.tipAxis, (1.1 + bounce) * te);
  }

  /** Death without a death clip (see topplePose): the frozen frame pitches back about its feet and sinks a little. */
  private toppleOver(dt: number): void {
    const m = this.model;
    if (!m) return;
    this.toppleT += dt;
    const { pitch, sink } = topplePose(this.toppleT);
    m.root.rotation.x = pitch;
    // (A giant eye's body hangs below its tilt pivot by half its height: keep that offset, as driveStatic does.)
    m.root.position.y = (this.eyePivot ? -this.eyePivot.position.y : 0) + sink;
  }

  /** Set by the combat system: the clatter of a skeleton falling apart. */
  onCollapse?: (x: number, y: number, z: number) => void;

  private wingBones: Array<{ b: Object3D; bind: Quaternion; side: number }> | null = null;
  private wingBeat = 0;

  /** Beating wings for a clip-less flyer: each wing's root rocks about the body's forward axis (slower when dying). */
  private flapWings(m: ModelRig, dt: number): void {
    const w = this.def.wings;
    if (!w) return;
    if (!this.wingBones) {
      this.wingBones = [];
      for (const [name, side] of [[w.right, 1], [w.left, -1]] as const) {
        const b = m.bone(new RegExp('^' + name + '$'));
        if (b) this.wingBones.push({ b, bind: b.quaternion.clone(), side });
      }
    }
    this.wingBeat += dt * w.rate * (this.alive ? 1 : 0.3) * Math.PI * 2;
    const a = Math.sin(this.wingBeat) * w.amp * (this.alive ? 1 : 0.4);
    m.root.updateWorldMatrix(true, true);
    const fwd = _fwd.set(0, 0, 1).applyQuaternion(m.frame.getWorldQuaternion(_fq));
    for (const x of this.wingBones) {
      x.b.quaternion.copy(x.bind);
      turnedAbout(x.b, fwd, a * x.side, x.b.quaternion);
      x.b.updateWorldMatrix(false, true);
    }
  }

  /**
   * A body without clips (the wyrm, the shades, the crocs, the Ember Rider, the seated Hollow King) moves by hand:
   * a gait bob or slither while travelling, a lean back on the wind-up and a lunge on the blow, a flinch when hit,
   * a topple when it dies, and breathing at rest.
   */
  private driveStatic(m: ModelRig, st: EnemyState, dt: number, yawRate: number): void {
    const H = m.height;
    const motion = STATIC_MOTION[this.def.kind] ?? 'stride';
    const v = this.groundSpeed;
    const k = Math.min(1, v / Math.max(0.5, H * 0.6));
    this.gaitPhase += dt * (motion === 'slither' ? 2.2 + v * 1.4 : motion === 'gallop' ? 2 + v * 1.25 : 1.6 + (v / Math.max(0.4, H)) * 5);
    const ph = this.gaitPhase;
    const t = this.time;
    let y = 0;
    let pitch = 0;
    let roll = 0;
    let wiggle = 0;
    let sy = 1 + Math.sin(t * 0.9) * 0.012;
    switch (motion) {
      case 'gallop':
        y = Math.abs(Math.sin(ph)) * 0.05 * H * k;
        pitch = Math.sin(ph * 2) * 0.06 * k + 0.04 * k;
        break;
      case 'slither':
        wiggle = Math.sin(ph) * 0.2 * (0.25 + k);
        y = Math.abs(Math.sin(ph * 2)) * 0.01 * H * k;
        break;
      case 'hover':
        y = (Math.sin(t * 1.6) * 0.5 + 0.5) * 0.05 * H; // (rises from its rest height, never sinks into the floor)
        pitch = 0.12 * k;
        roll = Math.sin(t * 0.8) * 0.03 + Math.sin(ph) * 0.03 * k;
        break;
      case 'wade':
        y = Math.sin(t * 1.3) * 0.03 * H;
        roll = Math.sin(t * 0.7) * 0.04 + Math.sin(ph) * 0.05 * k;
        pitch = 0.06 * k;
        break;
      case 'fly':
        y = Math.sin(t * 1.2) * 0.06 * H;
        roll = Math.max(-0.6, Math.min(0.6, -yawRate * 0.35));
        pitch = 0.08 * k + Math.sin(t * 2.4) * 0.03;
        break;
      case 'seated':
        sy = 1 + Math.sin(t * 0.7) * 0.015;
        break;
      default: // heavy stride
        y = Math.abs(Math.sin(ph)) * 0.03 * H * k;
        roll = Math.sin(ph) * 0.045 * k;
        pitch = 0.05 * k;
    }
    // Wind-up: rear back (a horse rears, a croc lifts its head); the blow: lunge forward; a hit: flinch back.
    if (st === 'windup') {
      const p = Math.min(1, this.stateClock / Math.max(0.1, this.brain.p.windup));
      const ease = p * p * (3 - 2 * p);
      pitch -= ease * (motion === 'gallop' ? 0.42 : motion === 'seated' ? 0.08 : 0.2);
      sy += ease * 0.04;
    }
    pitch += this.lunge * this.lunge * (motion === 'gallop' ? 0.3 : motion === 'seated' ? 0.1 : 0.28);
    pitch -= this.flinch * 0.16;
    if (!this.alive) {
      // No death clip: topple onto one side and settle.
      const d = Math.min(1, this.deadFor / 0.9);
      const e = 1 - (1 - d) * (1 - d);
      roll = e * 1.35;
      pitch *= 1 - e;
      y = -e * 0.12 * H;
      wiggle = 0;
    }
    const r = m.root;
    const a = Math.min(1, dt * 14);
    // (A giant eye's body hangs below its tilt pivot by half its height: keep that offset.)
    const base = (this.eyePivot ? -this.eyePivot.position.y : 0) - this.legDrop;
    r.position.y += (base + y - r.position.y) * a;
    r.rotation.x += (pitch - r.rotation.x) * a;
    r.rotation.z += (roll - r.rotation.z) * a;
    r.rotation.y += (wiggle - r.rotation.y) * a;
    // (Big Gerald's arms drive his body's scale: the mantle breathes and squeezes as he inks. Review 2026-11-29.)
    if (!this.octo) r.scale.set(1, sy, 1);
    if (LEG_GAIT.has(this.def.kind)) this.driveLegs(m, ph, k);
  }

  private legs: Array<{ b: Object3D; tip: Object3D; bind: Quaternion; set: number; dir: Vector3; reach: number }> | null = null;
  /** How far the body is lowered so its curled legs reach the ground. */
  private legDrop = 0;

  /**
   * A many-legged body with a rig but no clips (the Spider Chapel). Its legs are modelled curled, hanging, so each one
   * is aimed (root to tip, as one stiff limb) at a foothold on the ground out from the body, the body lowered until the
   * shortest leg reaches; the footholds swing forward and back in two alternating sets and the swinging set lifts, so
   * it walks on its feet instead of gliding. Legs are the bone chains whose tip hangs below their root; every frame
   * starts again from the bind pose (no clip rewrites these bones).
   */
  private driveLegs(m: ModelRig, ph: number, k: number): void {
    m.root.updateWorldMatrix(true, true);
    const groundY = this.object.position.y;
    if (!this.legs) {
      this.legs = [];
      const centre = m.root.getWorldPosition(new Vector3());
      const isBone = (o: Object3D | null) => !!(o as { isBone?: boolean } | null)?.isBone;
      let hip = -Infinity, minReach = Infinity;
      m.root.traverse((o) => {
        if (!isBone(o) || !isBone(o.parent)) return;
        // (The start of a chain: its parent branches, so the links further down are not counted again.)
        if (o.parent!.children.filter(isBone).length < 2) return;
        // A chain: every link has exactly one bone child, at least five links deep.
        let tip: Object3D = o; let n = 1;
        for (;;) { const kids = tip.children.filter(isBone); if (kids.length !== 1) break; tip = kids[0]; n++; }
        if (n < 5 || tip.children.some(isBone)) return;
        const p0 = o.getWorldPosition(new Vector3()), p1 = tip.getWorldPosition(new Vector3());
        if (p0.y - p1.y < m.height * 0.12) return;
        const dir = new Vector3(p1.x - centre.x, 0, p1.z - centre.z);
        if (dir.lengthSq() < 1e-4) return;
        dir.normalize();
        const reach = p0.distanceTo(p1);
        hip = Math.max(hip, p0.y); minReach = Math.min(minReach, reach);
        this.legs!.push({ b: o, tip, bind: o.quaternion.clone(), set: 0, dir, reach });
      });
      this.legs.sort((x, y) => Math.atan2(x.dir.z, x.dir.x) - Math.atan2(y.dir.z, y.dir.x));
      this.legs.forEach((L, i) => { L.set = i % 2; });
      // (Measured from the model's own feet origin, not the ground under it, so it holds wherever the body first loads.)
      const rootY = m.root.getWorldPosition(new Vector3()).y + this.legDrop;
      if (this.legs.length) this.legDrop = Math.max(0, hip - rootY - minReach * 0.9);
      return; // (the drop takes effect from the next frame's body placement)
    }
    const up = _fwd.set(0, 1, 0);
    for (const L of this.legs) {
      const s = ph + L.set * Math.PI;
      L.b.quaternion.copy(L.bind);
      L.b.updateWorldMatrix(true, true);
      const a = L.b.getWorldPosition(_legA);
      const cur = L.tip.getWorldPosition(_legB).sub(a);
      const lift = Math.max(0, Math.cos(s)) * k * 0.1 * L.reach;
      // (The mesh foot reaches a little past the last bone: aim the bone 0.45 m above the ground; measured both ways.)
      const h = Math.max(0.5, a.y - groundY - 0.45 - lift);
      const R = Math.sqrt(Math.max(L.reach * L.reach - h * h, (0.15 * L.reach) ** 2));
      const dir = _legD.copy(L.dir).applyAxisAngle(up, Math.sin(s) * 0.28 * k);
      const want = _legW.set(dir.x * R, -h, dir.z * R);
      const axis = _legX.crossVectors(cur, want);
      if (axis.lengthSq() < 1e-8) continue;
      L.b.quaternion.copy(turnedAbout(L.b, axis.normalize(), cur.angleTo(want), _fq));
      L.b.updateWorldMatrix(false, true);
    }
  }
}

const _legA = new Vector3(), _legB = new Vector3(), _legD = new Vector3(), _legW = new Vector3(), _legX = new Vector3();

/** Rigged bodies with no clips whose leg chains are walked by hand (see Enemy.driveLegs). */
const LEG_GAIT: ReadonlySet<string> = new Set(['spiderchapel']);

/** How long a clip body with no death clip (the log giant) takes to topple, how far back it pitches, how deep it sinks. */
const TOPPLE_LEN = 0.9;
const TOPPLE_PITCH = (80 * Math.PI) / 180;
const TOPPLE_SINK = 0.3;

/**
 * The generic topple, `t` seconds after death: how far the frame has pitched back about its feet (radians; negative
 * is backwards, as driveStatic reads it) and sunk (metres). Gravity's shape, like the heap's tip: slow to start, fast
 * at the end, a little rebound as it lands.
 */
/** Health as a share of the co-op-scaled maximum, 0..1: what every bar shows (a co-op boss has 1.8x its def's hp). */
/**
 * A penned mob's step from (x, z) toward (nx, nz): inside its pen, kept to the edge; pushed out of it (a whirl, a
 * pull), back toward the nearest edge by at most `step`, never jumping there in one frame.
 */
export function penStep(pen: { x: number; z: number; r: number }, x: number, z: number, nx: number, nz: number, step: number): [number, number] {
  const ox = x - pen.x, oz = z - pen.z, od = Math.hypot(ox, oz);
  if (od > pen.r) {
    const back = Math.min(step, od - pen.r);
    return [x - (ox / od) * back, z - (oz / od) * back];
  }
  const kx = nx - pen.x, kz = nz - pen.z, kd = Math.hypot(kx, kz);
  return kd > pen.r ? [pen.x + (kx / kd) * pen.r, pen.z + (kz / kd) * pen.r] : [nx, nz];
}

/** A boss's next move: one in range whose phase it has reached (BossAttack.from), by weight; null if none. */
export function pickAttack(attacks: readonly BossAttack[], dist: number, phase: 1 | 2 | 3, rnd: () => number = Math.random): BossAttack | null {
  const usable = attacks.filter((a) => a.range >= dist && (a.from ?? 1) <= phase);
  if (!usable.length) return null;
  let r = rnd() * usable.reduce((t, a) => t + a.weight, 0);
  for (const a of usable) { r -= a.weight; if (r <= 0) return a; }
  return usable[usable.length - 1];
}

export function hpShare(e: { hp: number; hpScale: number; def: { maxHp: number } }): number {
  const max = e.def.maxHp * e.hpScale;
  return max > 0 ? Math.min(1, Math.max(0, e.hp / max)) : 0;
}

export function topplePose(t: number): { pitch: number; sink: number } {
  const k = Math.min(1, Math.max(0, t / TOPPLE_LEN));
  const e = k * k;
  const bounce = k >= 1 ? Math.exp(-(t - TOPPLE_LEN) * 9) * Math.sin((t - TOPPLE_LEN) * 28) * 0.06 : 0;
  return { pitch: -(TOPPLE_PITCH - bounce) * e, sink: -TOPPLE_SINK * e };
}

/** Clip keys to try for each move, best first (Meshy preset names match by substring). */
export function attackClips(kind: BossAttackKind | undefined): string[] {
  switch (kind) {
    case 'slam': case 'roots': case 'grove': return ['charged_ground_slam', 'heavy', 'attack'];
    case 'volley': return ['charged_spell_cast', 'mage_s', 'cast', 'attack'];
    case 'summon': case 'blink': case 'matrix': return ['shouting', 'charged_spell_cast', 'mage_s', 'cast', 'attack'];
    case 'breath': case 'roar': return ['zombie_scream', 'shouting', 'roar', 'attack'];
    // A swing or a charge: the plain Attack clip, which boss bodies list under 'heavy' ('attack' is their slam).
    case 'sweep': case 'lash': case 'charge': return ['heavy', 'attack'];
    // A bite: its own clip where the body has one (the typos' crouched bite), else the swing.
    case 'bite': return ['bite', 'heavy', 'attack'];
    // A throw: the over-shoulder throw where the body has one (the cyclopes, the log giant), else the swing.
    case 'boulder': case 'logthrow': return ['throw', 'heavy', 'attack'];
    case 'punch': return ['punch', 'attack'];
    case 'grab': return ['grab', 'attack'];
    case 'cupmortar': case 'cupvolley': return ['throw', 'heavy', 'attack'];
    case 'web': case 'webdrop': return ['attack', 'heavy'];
    case 'kaleido': case 'eyebeam': case 'mirror': case 'hop': return ['attack', 'cast'];
    case 'snowstorm': return ['heavy', 'cast', 'attack'];
    default: return ['attack', 'heavy'];
  }
}

type StaticMotion = 'gallop' | 'slither' | 'hover' | 'wade' | 'fly' | 'seated' | 'stride';
/** How each clip-less body moves (see driveStatic). */
const STATIC_MOTION: Partial<Record<string, StaticMotion>> = {
  'dmt-entity': 'hover', koi: 'fly', jellyfish: 'hover',
  emberrider: 'gallop', croc: 'slither', rivershade: 'hover', lurker: 'wade', wyrm: 'fly', hollowking: 'seated', marshdemon: 'stride',
};

/**
 * A thrown thing that reads in the dark (the octopus's barrels were black lumps in the sunken city's murk): its own
 * texture, lit (`glow` tints that light: a burning rock's is orange).
 */
export function litWood(materials: readonly MeshStandardMaterial[], intensity = 0.45, glow = 0xffffff): void {
  for (const m of materials) {
    m.emissive.set(glow);
    m.emissiveMap = m.map;
    m.emissiveIntensity = intensity;
  }
}

/**
 * A held body's tilt about the world's x and z (its swing on its grip, Dangle), whatever way it faces: Euler order
 * 'ZXY' turns it by its yaw first, then tips it about world x and z.
 */
export function applyHeldTilt(r: { order: string; x: number; z: number }, tiltX: number, tiltZ: number): void {
  r.order = 'ZXY';
  r.x = tiltX;
  r.z = tiltZ;
}

/**
 * How bright a hit flashes a material of base colour `c`: fully on a dark body, softly on a pale one (bone white
 * bloomed into a white blot, playtest 2026-11-18).
 */
export function hitFlash(c: { r: number; g: number; b: number }): number {
  const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const t = Math.min(1, Math.max(0, (lum - 0.15) / 0.55));
  return 1.4 - t * t * (3 - 2 * t) * 1.05;
}

/**
 * Where a lurker's feet go (`ENEMY_DEFS[*].lurk`): on the bottom (`under`) while calm; roused, up under the water line
 * (`floatAt`) until only its top `eyes` metres are out; on dry land (the bottom above the water line) the ground.
 */
export function lurkLevel(def: EnemyDef, roused: boolean, under: number): number {
  const water = def.floatAt ?? -Infinity;
  if (!def.lurk || under >= water || !roused) return under;
  return Math.max(under, water - (def.height - def.lurk.eyes));
}
