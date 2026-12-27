import { squeezeTurns } from './Squeeze';
import { type AnimationAction, type Bone, Color, Group, LoopOnce, Matrix4, Quaternion, Vector3, type Mesh, type MeshStandardMaterial, type Object3D, type SkinnedMesh, type Sprite } from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { layerWeight, loadModelOrWarn, ModelRig } from '../models/ModelRig';
import { MissingModelPlaceholder } from '../models/Placeholder';
import { PipeSmoke } from '../render/Smoke';
import { capeKeepAttribute, patchCape, patchRobeWind } from '../render/Materials';
import { glowSprite } from '../render/Glow';
import { LeanCup } from '../render/LeanCup';
import { MODELS } from '../data/models';
import type { Mode } from '../player/CharacterController';
import type { CharacterDef, WeaponKind } from './roster';
import { CYCLONE, type BurstKind } from '../combat/Skills';
import { cutSeconds, cutStrike, heroClipsOf, moveCut, type ClipCut, type HeroClips } from './heroClips';
import { easeLean, slopeTarget, yawDelta, type Lean } from './SlopeLean';
import { footPlan, legIK } from './FootIK';
import { SNACK, snackPose, snackRest } from './Snack';
import { FLICK, flickSpill, flickWeight } from './Flick';

const _lookUp = new Vector3(0, 1, 0);
/** The bone a look turns: the neck, else the head. */
function findNeck(root: Object3D): Object3D | null {
  let neck: Object3D | null = null, head: Object3D | null = null;
  root.traverse((o) => {
    if (!(o as { isBone?: boolean }).isBone) return;
    if (!neck && /neck/i.test(o.name)) neck = o;
    if (!head && /head$/i.test(o.name)) head = o;
  });
  return neck ?? head;
}

export interface RigPose {
  mode: Mode;
  /** Horizontal speed, m/s. */
  speed: number;
  /** 0..1 progress of an attack swing or cast, undefined when idle. */
  attack?: number;
  /** Which combo hit (0..2), 'skill', 'heavy' (charged) or 'burst'. Drives the swing shape. */
  attackKind?: number | 'skill' | 'heavy' | 'burst' | 'spell';
  /** The bar spell being cast (attackKind 'spell'): picks its move (heroClips spellCut). */
  spellId?: string;
  /** Static NPC poses. */
  pose?: 'sit' | 'kneel' | 'row' | 'ride' | 'carry' | 'drink' | 'fish' | 'telescope' | 'read' | 'pray' | 'stir' | 'offer' | 'bow' | 'banner' | 'sitSword' | 'lantern' | 'throne' | 'watch' | 'talk'
    /** The shared emotes (models/Emotes.ts): a bystander's reaction. */
    | 'cheer' | 'wave' | 'dance' | 'ymca' | 'shrug' | 'stomp' | 'jacks' | 'clap';
  /** Turns the head alone this far (radians, to the body's left), the pose kept: an NPC watching someone pass. */
  look?: number;
  /** Seconds since landing, for the landing crouch. */
  landed?: number;
  /** How long the whole swing or cast lasts, so the clip is fitted to it. */
  attackDuration?: number;
  /** Holding the heavy attack: freeze the swing at its wind-up. */
  charging?: boolean;
  /** The hero's burst (Q) in progress: which one and seconds since it began. */
  burst?: { kind: BurstKind; t: number };
  /** Climbing: metres per second along the wall (up positive), so the climb clip keeps pace and stops when still. */
  climbRate?: number;
  /** Held in Big Gerald's coil this many seconds: the struggle over the air pose (Squeeze.ts). */
  squeezed?: number;
  /** Took a hit `t` seconds ago; `big` (the caller decides: ≥ 15 % of max HP) plays the whole reaction, else a flinch layer. */
  hurt?: { t: number; big: boolean };
  /** A dodge began `t` seconds ago (the controller does the dash; the body rolls). */
  dodge?: { t: number };
  /** Down: the death clip, held on its last frame. */
  dead?: boolean;
  /** Holding a mob up one-handed by the neck (CarrySystem), 0..1 of the way into the pose. */
  holding?: number;
  /** Sir Aldric threw his wall `t` seconds ago toward (x, z) (a unit direction): his cup hand flicks that way (Flick). */
  flick?: { t: number; x: number; z: number };
}



/** How far the weapon's tip sits from the hand, for a body whose weapon is baked into its mesh (weaponTips). */
const WEAPON_REACH: Record<WeaponKind, number> = { sword: 1.1, greatsword: 1.6, bow: 0.7, staff: 1.5 };
/**
 * The guard and the tip of a held prop, metres up its own axis (props stand point-down with their feet at 0, scaled
 * to their registry height, slid so the grip lands in the fist: greatsword.glb 1.45 m, grip 1.18 up; staff.glb
 * 1.75 m, grip 1.05 up, the knob that casts at the top).
 */
const PROP_ENDS: Record<WeaponKind, [number, number]> = { greatsword: [0.95, 0.05], sword: [0.95, 0.05], staff: [1.0, 1.7], bow: [0.95, 0.05] };
/** A small hit: the reaction's first `flinch` seconds, over the upper body, in `seconds`. */
const FLINCH = { flinch: 0.55, seconds: 0.35 };
/** Model pulled into the right hand while attacking; null when the body's own baked weapon does the job. */
const WEAPON_MODEL: Record<WeaponKind, string | null> = { sword: null, greatsword: 'greatsword', bow: null, staff: 'staff' };
/**
 * How each hero flies: Orlan simply floats (his robe is enough), Wren straddles her bow and rides it, Sir Aldric
 * glides on his cape. Ride props sit in the body's own frame (x = the body's left, y up from the feet, z forward),
 * metres. Wren's bow lies lengthwise under her, string side up (archer-bow.glb: long axis y, string toward +x), so its
 * front limb rises ahead of her like a prow.
 */
type RideProp = { model: string; x: number; y: number; z: number; rx: number; ry: number; rz: number; slide: number };
const RIDE: Record<WeaponKind, RideProp | 'cape' | 'float' | null> = {
  staff: 'float',
  bow: { model: 'bow', x: 0, y: 0.8, z: 0.1, rx: Math.PI / 2, ry: Math.PI / 2, rz: 0, slide: -0.75 },
  greatsword: 'cape',
  sword: 'cape',
};
/** The playable bodies (NPC rigs never fly or carry a hero's props). */
const HEROES = new Set(['knight', 'archer', 'wizard']);
/**
 * Wren's bow in her left hand on foot (mixamorigLeftHand frame, solved at full draw of Archery_Shot: upright, string
 * toward her), and how far each shot clip turns her side-on so the arrow line points at the target (the clips aim
 * ~100° to her side, as real archers stand).
 */
const HELD_BOW = { x: 0, y: 0.08, z: 0, rx: 0.453, ry: -0.126, rz: -1.191, slide: -0.75 };
/** Between shots the bow is slung across her back, over the quiver (body frame: centre, and the bow's long axis). */
const STOWED_BOW = { at: new Vector3(0.02, 1.2, -0.2), along: new Vector3(-0.5, 1, 0).normalize() };
const SHOT_TURN: Record<string, number> = { attack: -1.74, heavy: -2.36, cast: -1.48 };
/** Wren astride the bow: thigh lift, knee bend, legs apart, hands down on the front limb. */
/**
 * Wren astride the bow: thigh lift, knee bend, legs apart, lean; her arms are aimed (not turned) so the hands rest on
 * the bow's front limb whatever her idle clip does: `elbow` and `grip` are points in the body frame (left side; the
 * right side mirrors x). `frame`: the moment of her idle clip she holds while riding.
 */
const SEAT = { thigh: -1.25, knee: 1.35, spread: 0.22, lean: 0.18, frame: 0.55, elbow: [0.24, 1.1, 0.08], grip: [0.07, 0.9, 0.36] };
const HAND_BONE = /right.?hand|hand[_.]?r\b|righthand/i;
const _pq = new Quaternion();
const _bq = new Quaternion();
const _q = new Quaternion();
const _fq = new Quaternion();
const LATERAL = new Vector3();
const FORWARD = new Vector3();
const UP = new Vector3();
/**
 * How Sir Aldric holds his cup of lean (left hand, metres): its axis along his knuckles (rim toward the index finger),
 * the middle knuckle `knuckleAt` up the cup, its wall `palm` off the knuckle line on the palm side and set `inset`
 * back toward the wrist; then every finger joint curls until the next one lies `finger` (thumb `thumb`) off the wall,
 * the gauntlet's thickness. The sip is Stand_and_Drink's left arm, neck and head, layered over whatever he is doing,
 * from `from` to `to` of the clip (hand at the mouth around 0.4–0.55), with a slurp at `slurpAt`.
 */
const CUP_HOLD = { knuckleAt: 0.085, palm: 0.017, inset: 0.018, finger: 0.011, thumb: 0.012 };
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const;
const SIP = { from: 0.3, to: 0.66, slurpAt: 0.45, weight: 30, every: [10, 16] as const, tilt: 1.2 };
const SIP_BONES = /left(shoulder|arm|forearm|hand)|neck|head/i;
/**
 * Wren standing still (the playtest of 2026-12-26: "why is the archer standing weirdly ... they should be standing
 * straight"). His idle clip stands him wide with a knee bent and a boot out in front, and he is held on its first
 * frame (SHROOM.frame), so he never shifts off it. On his feet and still, his hips and legs take the upright first
 * frame of his fall instead: `share` of them a second in and out (the layer's share of those bones, ModelRig.layerWeight).
 */
const STAND = { clip: 'death', at: 0, bones: /hips|leg|foot|toe/i, weight: 30, rate: 9 };
const LEFT_ARM = /left(shoulder|arm|forearm|hand)/i;
const RIGHT_ARM = /right(shoulder|arm|forearm|hand)/i;
/**
 * His mouth, from the head bone along the body's up and forward axes (metres): where a sip brings the rim. On his
 * helmet (measured) the eye slit is 0.09-0.1 up and the face plate's front 0.14-0.15 forward; the mouth is low on it.
 */
const MOUTH = { up: 0.035, fwd: 0.155 };
/** In flight the cup is carried at the chest, gripped as at the start of a sip (Stand_and_Drink at this fraction). */
const CARRY_AT = 0.22;
/**
 * Wren's snack: a psychedelic mushroom from the pouch on her right hip to her mouth, every `every` seconds while she
 * stands about. Points in her body frame (metres; her right side is -x). `size`: the mushroom, metres tall.
 */
const SHROOM = {
  every: [7, 12] as const, size: 0.15, frame: 0,
  /** Her mouth, from the head bone along the body's up and forward axes (metres, measured): where a bite brings the cap. */
  bite: { up: 0.035, fwd: 0.12 },
  /** As she bites, the mushroom points this far (radians) back from straight up, toward her lips. */
  biteTilt: 0.6,
  /** How far each fingertip's bone stays off the stem's centre (the stem's radius plus a finger pad), metres. */
  stem: 0.011,
  /** Her right arm hanging easy between snacks (the calm frame holds it out, palm up). */
  restElbow: [-0.23, 1.13, -0.04], restHand: [-0.25, 0.87, 0.03],
  mouth: [-0.04, 1.49, 0.17], mouthElbow: [-0.26, 1.2, 0.1],
};
/**
 * Wren's hands: her mesh was modelled with open hands and crumples when a finger joint bends past about 30°, so the
 * clips' finger curls are eased toward that open bind pose, keeping `keep` of them (`keepShot` while she shoots, when
 * one hand holds the bow and the other the string).
 */
const HAND = { keep: 0.38, keepShot: 0.8, close: 0.8 };
/** Where a swimmer's hips ride above the controller's feet: just under the surface (CONTROLLER.swimFloat = 1.05). */
const SWIM_HIPS = 0.92;
const _t = new Vector3();
const _a = new Vector3();
const _b = new Vector3();
const _ax = new Vector3();
const _fwd = new Vector3();
/** Foot planting (FootIK), for a 1.8 m body: the hips drop at most `drop`, a foot rises at most `raise`; eased at `rate`/s. */
const FEET = { drop: 0.3, raise: 0.4, rate: 12 };
const _mouth = new Vector3();
const _drink = new Vector3();
const _q2v = new Vector3();
const _drink2 = new Vector3();
const _pinch = new Vector3();
const _pinchAcross = new Vector3();
const _pinchT = new Vector3();
const _pinchI = new Vector3();
/** How far back a seated body may lean (radians): a relaxed slouch, never lying flat. */
const SIT_LEAN = 0.22;
const _rim = new Vector3();
/** The cup-hand flick's way, and its reach target. */
const _flkD = new Vector3();
const _flkT = new Vector3();
const _flkW = new Vector3();
const smooth = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

/** Turns a bone about a world-space axis (applied on top of whatever the clip posed this frame). */
function turnBone(bone: Object3D | null, axis: Vector3, angle: number): void {
  if (!bone || !bone.parent || angle === 0) return;
  bone.parent.getWorldQuaternion(_pq);
  _bq.copy(_pq).multiply(bone.quaternion);
  _q.setFromAxisAngle(axis, angle);
  _bq.premultiply(_q);
  bone.quaternion.copy(_pq.invert().multiply(_bq));
  bone.updateWorldMatrix(false, true);
}
const OFF_HAND_BONE = /left.?hand|hand[_.]?l\b|lefthand/i;

/** Each finger bone's local rotation in the skin's bind pose (from the skeleton's inverse bind matrices). */
function bindFingers(model: ModelRig): Array<{ bone: Object3D; rest: Quaternion; clip: Quaternion; held: boolean }> {
  let skinned: SkinnedMesh | null = null;
  model.root.traverse((o) => { if (!skinned && (o as SkinnedMesh).isSkinnedMesh) skinned = o as SkinnedMesh; });
  const sk = (skinned as SkinnedMesh | null)?.skeleton;
  if (!sk) return [];
  const out: Array<{ bone: Object3D; rest: Quaternion; clip: Quaternion; held: boolean }> = [];
  sk.bones.forEach((bone, i) => {
    if (!/hand(thumb|index|middle|ring|pinky)[1-3]$/i.test(bone.name)) return;
    const pi = sk.bones.indexOf(bone.parent as Bone);
    if (pi < 0) return;
    const local = sk.boneInverses[pi].clone().multiply(sk.boneInverses[i].clone().invert());
    const rest = new Quaternion();
    local.decompose(new Vector3(), rest, new Vector3());
    out.push({ bone, rest, clip: new Quaternion(), held: false });
  });
  return out;
}

/**
 * A character body: a Meshy glTF driven by pose → clip mapping (a hero's moves are measured cuts, heroClips.ts), with
 * the held props and Orlan's pipe smoke. The blade trail is CombatFx's (weaponTips gives it the blade's ends).
 * Until the model file exists the body is a MissingModelPlaceholder. The root sits at the feet; the caller
 * sets `root.rotation.y` from the controller yaw.
 */
export class Rig {
  readonly root = new Group();
  /** The loaded glTF, once its file is on disk. */
  model: ModelRig | null = null;
  private placeholder: MissingModelPlaceholder | null;
  private hand: Object3D | null = null;
  private offHand: Object3D | null = null;
  /** Weapon prop parented to the hand (staff, greatsword); scaled in while attacking. */
  private prop: Group | null = null;
  private weaponGlow: number | null = null;
  /** The neck or head bone (false: the body has none). */
  private neck: Object3D | false | undefined;
  private propRig: ModelRig | null = null;
  private propBase = 1;
  private propShown = 0;
  /** Boneless bodies hold their prop at a fixed anchor that the rig swings itself. */
  private anchor: Group | null = null;
  private wasCharging = false;
  private lastKind: RigPose['attackKind'] = undefined;
  /** Orlan's pipe. */
  private smoke: PipeSmoke | null = null;
  private staticPhase = Math.random() * 6;
  /** The glow under Orlan's hem while he floats up a wall. */
  private climbGlow: Sprite | null = null;
  /** World-space effects (the pipe smoke, the cup's drops, Wren's sparkles). */
  private readonly fx = new Group();
  private lastAttack: number | undefined;
  /** The hero's measured clip windows (heroClips.ts); null for NPC bodies. `takeoff` is the jump's take-off window as a cut. */
  private hero: HeroClips | null = null;
  private takeoff: ClipCut | null = null;
  /** The robe's hem-wind uniforms (patchRobeWind), driven harder while Orlan moves. */
  private readonly robeWinds: Array<{ value: number }> = [];
  /** A small hit's flinch layer over whatever the hero is doing, and when the last hurt and dodge were seen. */
  private flinch: { action: AnimationAction; t: number } | null = null;
  private lastHurt = -1;
  private lastDodge = -1;
  /** The gait playing ('walk' | 'run' | ''), for the walk↔run hysteresis. */
  private gait = '';
  /** 0 on foot … 1 flying, eased, so take-off and landing blend. */
  private flight = 0;
  private flightTime = 0;
  /** The staff or bow ridden while flying, and its exhaust glow. */
  private ride: Group | null = null;
  private rideGlow: Sprite | null = null;
  private capeLift: { value: number } | null = null;
  /** Wren's bow in hand for a shot and slung on her back between shots (in the air she shoots off the one she rides). */
  private heldBow: Group | null = null;
  private stowedBow: Group | null = null;
  /** Wren's mushroom snack: the mushroom in her hand, the snack in progress, and the sparkles it leaves. */
  private shroom: Group | null = null;
  /** Its height in the holder's units (the holder is scaled to the hand), and her fingers' bind pose (see HAND). */
  private shroomLen = 0;
  private shroomH = 0;
  /** Her fingers' bind pose, and the clip's rotation they had before being eased this frame (put back next frame). */
  private fingerRest: Array<{ bone: Object3D; rest: Quaternion; clip: Quaternion; held: boolean }> = [];
  /** Hand and finger bones by name (`RightHandIndex1`, `LeftHand`...), looked up once. */
  private readonly digits = new Map<string, Object3D | null>();
  private snack: { t: number } | null = null;
  private snackIn: number = SHROOM.every[0];
  private readonly sparkles: Sprite[] = [];
  private tripLeft = 0;
  /** Spin of the moonsap cyclone (radians about the vertical) and the lean flung off the blade. */
  private spin = 0;
  private readonly flung: Array<{ s: Sprite; v: Vector3; age: number }> = [];
  /** Eased side-on turn of a shot (radians about the vertical). */
  private shotTurn = 0;
  /** Wren's upright legs (STAND): the layer, its share of his hips and legs now, and whether this frame stands him still. */
  private stand: AnimationAction | null = null;
  private stood = 0;
  private easy = false;
  private shotClip = '';
  private readonly seat = SEAT;
  /** Eased lift that floats a swimming body at the surface (see swimPose). */
  private swimLift = 0;
  /** Sir Aldric's lean: the cup, its pivot on the hand (grip orientation in cupGripQ), and the sip in progress. */
  private cup: LeanCup | null = null;
  private cupPivot: Group | null = null;
  private readonly cupGripQ = new Quaternion();
  /** His fingers wrapped round the cup (local rotations, solved once: the cup never moves in his hand). */
  private cupFingers: Array<{ bone: Object3D; q: Quaternion }> | null = null;
  private sip: { action: AnimationAction; w: number; slurped: boolean } | null = null;
  private sipIn: number = SIP.every[0];
  /** How far into the cup-hand flick the last frame was (its spill is counted between frames); -1 when none. */
  private flickAt = -1;
  /** The carry pose (cup at the chest in flight) is playing. */
  private carrying = false;
  /** Lean on the blade during the cyclone. */
  private readonly bladeGlows: Sprite[] = [];
  /** Sir Aldric's one-armed swing from the air (the attack cut's right arm over the glide). */
  private airSwing: AnimationAction | null = null;
  /** Sounds the rig asks for (set by main). */
  static sound: { slurp(gain: number): void; rustle?(): void; munch?(): void } | null = null;
  /** This body's own sounds instead of the shared ones (a remote player's hero: positional, and never a feat); null: silent. */
  sound: typeof Rig.sound | undefined = undefined;
  private get voice(): typeof Rig.sound { return this.sound === undefined ? Rig.sound : this.sound; }
  /** Bones turned procedurally this frame, with their clip pose (see turn). */
  private readonly turned: Array<{ bone: Object3D; q: Quaternion }> = [];
  private bones: Record<'hips' | 'spine0' | 'spine' | 'spine2' | 'neck' | 'head' | 'lArm' | 'rArm' | 'lForeArm' | 'rForeArm' | 'lUpLeg' | 'rUpLeg' | 'lLeg' | 'rLeg' | 'lFoot' | 'rFoot', Object3D | null> | null = null;

  constructor(readonly def: CharacterDef, modelId: string = def.id) {
    // Marker until the Meshy file arrives.
    this.placeholder = new MissingModelPlaceholder(def.accent);
    this.root.add(this.placeholder.group);
    void loadModelOrWarn(modelId, def.name).then((g) => { if (g) this.useModel(modelId, g); });
  }

  /** Installs a loaded glTF as the body (the world-space effects stay). */
  useModel(id: string, gltf: GLTF): void {
    if (this.placeholder) { this.root.remove(this.placeholder.group); this.placeholder = null; }
    if (this.model) this.root.remove(this.model.root);
    this.model = new ModelRig(id, gltf);
    this.root.add(this.model.root);
    this.hero = heroClipsOf(id);
    this.takeoff = this.hero ? { key: this.hero.jump.key, from: this.hero.jump.takeoff[0], to: this.hero.jump.takeoff[1], groundHips: true } : null;
    this.gait = '';
    this.hand = this.model.bone(HAND_BONE);
    this.offHand = this.model.bone(OFF_HAND_BONE);
    const hand = MODELS[id]?.hand;
    if (!this.hand && hand) {
      this.anchor = new Group();
      this.anchor.position.set(hand.x, hand.y, hand.z);
      this.model.frame.add(this.anchor);
    }
    const propId = WEAPON_MODEL[this.def.weapon];
    if (propId && (this.hand || this.anchor)) void loadModelOrWarn(propId, MODELS[propId]?.label).then((g) => { if (g) this.attachProp(propId, g); });
    if (MODELS[id]?.robe) for (const mat of this.model.materials) {
      patchRobeWind(mat, this.model.rawHeight * 0.55, 0.05);
      // The hem's wind strength lives in a uniform the patch makes at compile time: caught here so the walk can raise it.
      const patched = mat.onBeforeCompile;
      mat.onBeforeCompile = (shader, renderer) => {
        patched.call(mat, shader, renderer);
        const u = shader.uniforms.uRobeStrength as { value: number } | undefined;
        if (u && !this.robeWinds.includes(u)) this.robeWinds.push(u);
      };
      mat.needsUpdate = true;
    }
    const anchor = MODELS[id]?.smoke;
    if (anchor) {
      // On the pipe's bowl (wizard.glb, measured: right of the beard at chest height); the smoke itself is world-space.
      this.smoke = new PipeSmoke();
      this.smoke.emitter.position.set(anchor.x, anchor.y, anchor.z);
      this.model.frame.add(this.smoke.emitter);
      this.fx.add(this.smoke.particles);
    }
    if (id === 'knight' && this.offHand) void loadModelOrWarn('lean-cup', MODELS['lean-cup']?.label).then((g) => { if (g) this.attachCup(g); });
    if (id === 'archer' && this.hand) void loadModelOrWarn('purple-mushroom', MODELS['purple-mushroom']?.label).then((g) => { if (g) this.attachShroom(g); });
    if (id === 'archer') this.fingerRest = bindFingers(this.model);
    if (id === 'archer') for (let i = 0; i < 14; i++) {
      const sp = glowSprite(0xffffff, 0.05, 0, true);
      sp.visible = false;
      this.fx.add(sp);
      this.sparkles.push(sp);
    }
    if (this.model.hasClips) {
      const b = (re: RegExp) => this.model!.bone(re);
      this.bones = {
        hips: b(/hips$/i), spine0: b(/spine$/i), spine: b(/spine1$/i), spine2: b(/spine2$/i), neck: b(/neck$/i), head: b(/(^|:|mixamorig)head$/i),
        lArm: b(/leftarm$/i), rArm: b(/rightarm$/i), lForeArm: b(/leftforearm$/i), rForeArm: b(/rightforearm$/i),
        lUpLeg: b(/leftupleg$/i), rUpLeg: b(/rightupleg$/i), lLeg: b(/leftleg$/i), rLeg: b(/rightleg$/i),
        lFoot: b(/leftfoot$/i), rFoot: b(/rightfoot$/i),
      };
    }
    const ride = RIDE[this.def.weapon];
    if (ride === 'cape' && id === 'knight') {
      // Sir Aldric's cape hangs behind his back from the shoulders to the shins (knight.glb, bind pose: the hem
      // sheet lies behind z = -0.07 h, the calves in front of it).
      const mat = this.model.materials[0];
      let skinned: SkinnedMesh | null = null;
      this.model.root.traverse((o) => { if (!skinned && (o as SkinnedMesh).isSkinnedMesh) skinned = o as SkinnedMesh; });
      if (skinned) capeKeepAttribute(skinned);
      if (mat) this.capeLift = patchCape(mat, this.model.rawHeight, { shoulder: 0.79, back: -0.055, depth: 0.02, masked: !!skinned });
    } else if (ride && typeof ride === 'object' && HEROES.has(id)) {
      void loadModelOrWarn(ride.model, MODELS[ride.model]?.label).then((g) => {
        if (!g) return;
        this.attachRide(ride.model, g, ride);
        if (id === 'archer' && this.offHand) this.attachHeldBow(ride.model, g);
      });
    }
  }

  /** Sir Aldric's cup of lean, in his left hand. */
  private attachCup(gltf: GLTF): void {
    if (!this.model || !this.offHand) return;
    const rig = new ModelRig('lean-cup', gltf);
    this.cup = new LeanCup(rig.root, rig.height);
    this.model.root.updateWorldMatrix(true, true);
    const ws = new Vector3();
    this.offHand.getWorldScale(ws);
    const holder = new Group();
    holder.scale.setScalar(1 / Math.max(1e-4, ws.y));
    // (Seated in the hand on the first frame it is posed: see fitCup.)
    const pivot = new Group();
    pivot.add(this.cup.group);
    holder.add(pivot);
    this.offHand.add(holder);
    this.fx.add(this.cup.drops);
    this.cupPivot = pivot;
  }

  /**
   * The lean: a sip every so often while he stands or walks (the drink clip's arm and head layered over the base
   * clip, the rim brought to his mouth); anything else he does (an attack, a charge, a jump, flight, swimming) fades
   * the sip out at once and the base clip has the arm back. Between sips the wrist keeps the cup level; in flight he
   * carries it at his chest, the wrist turned up so the lean stays in. The liquid sloshes either way.
   */
  private animateCup(pose: RigPose, dt: number): void {
    const m = this.model;
    if (!this.cup || !this.cupPivot || !m) return;
    if (!this.cupFingers) this.fitCup();
    // On a wall both hands climb: the cup is tucked away until he is off the rock (the fingers follow the clip).
    const climbing = pose.mode === 'climb';
    this.cup.group.visible = !climbing;
    if (climbing) return;
    const cyclone = pose.burst?.kind === 'cyclone' ? pose.burst.t : -1;
    const calm = pose.mode === 'ground' && pose.attack === undefined && !pose.charging && pose.speed < 5.5 && !pose.hurt && !pose.dodge && !pose.dead && !pose.flick;
    if (!this.sip) {
      this.sipIn -= dt;
      if (this.sipIn <= 0 && calm) {
        const a = m.layer('drink', SIP_BONES);
        if (a) {
          a.reset();
          a.setLoop(LoopOnce, 1);
          a.clampWhenFinished = true;
          a.time = a.getClip().duration * SIP.from;
          a.setEffectiveWeight(0);
          a.play();
          this.sip = { action: a, w: 0, slurped: false };
        }
        this.sipIn = SIP.every[0] + Math.random() * (SIP.every[1] - SIP.every[0]);
      }
    }
    let lead = 0;
    let sipK = 0;
    if (this.sip) {
      const s = this.sip;
      const k = (s.action.time / s.action.getClip().duration - SIP.from) / (SIP.to - SIP.from);
      sipK = k;
      const done = !calm || k >= 1;
      s.w += ((done ? 0 : 1) - s.w) * Math.min(1, dt * (calm ? 5 : 25));
      s.action.setEffectiveWeight(s.w * SIP.weight);
      if (!s.slurped && k >= SIP.slurpAt) { s.slurped = true; this.voice?.slurp(1); }
      if (done && s.w < 0.02) { s.action.stop(); this.sip = null; }
      lead = s.w;
    }
    // In flight: the left arm holds the opening pose of a sip (cup at the chest), frozen, while the cape glides.
    const carry = m.layer('drink', LEFT_ARM);
    const carryW = cyclone < 0 ? this.flight : 0;
    if (carry) {
      if (carryW > 0.01) {
        if (!this.carrying) { carry.reset(); carry.play(); this.carrying = true; }
        carry.time = carry.getClip().duration * CARRY_AT;
        carry.paused = true;
        carry.setEffectiveWeight(carryW * SIP.weight);
      } else if (this.carrying) { carry.stop(); this.carrying = false; }
    }
    // The cup never turns in his fist: the wrist does the tipping and the levelling.
    this.cupPivot.quaternion.copy(this.cupGripQ);
    // The wall thrown: the cup hand eases a little way toward it, holds a beat and settles back (Flick), never back over
    // his shoulder (a throw behind him still flicks out in front of his chest).
    const fw = pose.flick ? flickWeight(pose.flick.t) : 0;
    if (pose.flick && fw > 0.001) {
      m.root.updateWorldMatrix(true, true);
      m.frame.getWorldQuaternion(_fq);
      FORWARD.set(0, 0, 1).applyQuaternion(_fq);
      FORWARD.y = 0;
      FORWARD.normalize();
      _flkD.set(pose.flick.x, 0, pose.flick.z);
      const front = _flkD.dot(FORWARD);
      if (front < 0.3) _flkD.addScaledVector(FORWARD, 0.3 - front).normalize();
      const bn = this.bones;
      if (bn?.lArm && bn.lForeArm && this.offHand) {
        // The hand's target in the world: where the clip holds it, eased out toward the throw and lifted a touch. CCD
        // passes (elbow, then shoulder) carry the hand there; it is a short way from the clip's pose, so the arm
        // bends no differently, it only opens a little.
        this.offHand.getWorldPosition(_flkW).addScaledVector(_flkD, FLICK.reach * fw);
        _flkW.y += FLICK.lift * fw;
        for (let pass = 0; pass < 8; pass++) {
          this.aim(bn.lForeArm, this.offHand, m.frame.worldToLocal(_flkT.copy(_flkW)), 1);
          this.aim(bn.lArm, this.offHand, m.frame.worldToLocal(_flkT.copy(_flkW)), 1);
        }
      }
    }
    if (cyclone >= 0 && cyclone < CYCLONE.pour) {
      // Tipped over the blade (the hand rolls about the forearm, rim toward the sword): the lean runs down it.
      const k = Math.min(1, cyclone / 0.25) * Math.min(1, (CYCLONE.pour - cyclone) / 0.15);
      this.pourByWrist(1.7 * k);
      if (k > 0.5) this.pourDrop();
    } else if (pose.flick && fw > 0.001) {
      // Tipped a little forward with the hand, and a few drops flung over the rim as it snaps out.
      _drink.set(0, 1, 0).multiplyScalar(Math.cos(FLICK.tilt * fw)).addScaledVector(_flkD, Math.sin(FLICK.tilt * fw));
      this.tipCup(_drink, 0.95, 1.15);
      const t = pose.flick.t;
      const n = flickSpill(this.flickAt < 0 || this.flickAt > t ? 0 : this.flickAt, t);
      for (let i = 0; i < n; i++) this.spillDrop(_flkD);
    } else this.levelByWrist(this.flight > 0.05 ? this.flight : 0.92 * (1 - lead));
    this.flickAt = pose.flick ? pose.flick.t : -1;
    // A sip tips the cup toward his face (base up and away, by the wrist) and brings the rim to his mouth (the clip
    // alone lifts it to the visor): the wrist, the shoulder and the elbow are turned in turn until both hold.
    if (this.sip && lead > 0.02 && this.bones?.head) {
      const bn = this.bones;
      m.root.updateWorldMatrix(true, true);
      m.frame.getWorldQuaternion(_fq);
      UP.set(0, 1, 0).applyQuaternion(_fq);
      FORWARD.set(0, 0, 1).applyQuaternion(_fq);
      const mouth = bn.head!.getWorldPosition(_mouth).addScaledVector(UP, MOUTH.up).addScaledVector(FORWARD, MOUTH.fwd);
      const tilt = SIP.tilt * smooth((sipK - 0.08) / 0.3) * (1 - smooth((sipK - 0.72) / 0.22));
      _drink.copy(UP).multiplyScalar(Math.cos(tilt)).addScaledVector(FORWARD, -Math.sin(tilt));
      for (let pass = 0; pass < 3; pass++) {
        this.tipCup(_drink, lead);
        for (const b of [bn.lArm, bn.lForeArm]) this.reach(b, mouth, lead);
      }
    }
    if (this.cupFingers) for (const f of this.cupFingers) f.bone.quaternion.copy(f.q);
    this.cup.update(dt);
  }

  /**
   * Seats the cup in Sir Aldric's left hand and closes his fingers round it: the cup's axis along the knuckle line,
   * its wall against the palm, then each finger joint (knuckle to tip) turned toward the cup's axis until the next
   * joint lies on the wall. Solved once from the posed hand; the cup is fixed to the hand, so the grip holds whatever
   * the arm does.
   */
  private fitCup(): void {
    const hand = this.offHand;
    const pivot = this.cupPivot;
    if (!this.model || !hand || !pivot || !this.cup) return;
    this.cupFingers = this.solveGrip('left', hand, pivot, this.cup);
    this.cupGripQ.copy(pivot.quaternion);
  }

  /**
   * The grip solve for a cup on `pivot` (a child of a holder on `hand`): the cup's axis along the knuckle line, its wall
   * against the palm, each finger joint turned toward the axis until the next joint lies on the wall. Returns the
   * fingers' solved local rotations ([] when the hand has no finger bones).
   */
  private solveGrip(side: 'left' | 'right', hand: Object3D, pivot: Group, cup: LeanCup): Array<{ bone: Object3D; q: Quaternion }> {
    const m = this.model;
    const holder = pivot.parent;
    if (!m || !holder) return [];
    const bone = (n: string) => m.bone(new RegExp(`${side}.?hand${n}$`, 'i'));
    const i1 = bone('Index1');
    const p1 = bone('Pinky1');
    const m1 = bone('Middle1');
    const m4 = bone('Middle4');
    if (!i1 || !p1 || !m1 || !m4) return [];
    m.root.updateWorldMatrix(true, true);
    const at = (o: Object3D) => holder.worldToLocal(o.getWorldPosition(new Vector3()));
    const I1 = at(i1);
    const M1 = at(m1);
    const W = at(hand);
    const up = I1.clone().sub(at(p1)).normalize();
    // Across the palm (wrist to knuckles), and out of it on the side the fingers close toward.
    const across = M1.clone().sub(W);
    across.addScaledVector(up, -across.dot(up)).normalize();
    const palm = new Vector3().crossVectors(across, up).normalize();
    if (palm.dot(at(m4).sub(M1)) < 0) palm.negate();
    const r = cup.radiusAt(CUP_HOLD.knuckleAt);
    pivot.position.copy(M1).addScaledVector(palm, r + CUP_HOLD.palm).addScaledVector(across, -CUP_HOLD.inset).addScaledVector(up, -CUP_HOLD.knuckleAt);
    pivot.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(palm, up, new Vector3().crossVectors(palm, up)));
    pivot.updateWorldMatrix(true, true);
    const g = cup.group;
    const fingers: Array<{ bone: Object3D; q: Quaternion }> = [];
    for (const f of FINGERS) {
      const thick = f === 'Thumb' ? CUP_HOLD.thumb : CUP_HOLD.finger;
      for (let j = 1; j <= 3; j++) {
        const jb = bone(f + j);
        const cb = bone(f + (j + 1));
        if (!jb || !cb) break;
        const p = jb.getWorldPosition(new Vector3());
        const toAxis = g.localToWorld(new Vector3(0, g.worldToLocal(p.clone()).y, 0)).sub(p).normalize();
        const dir = cb.getWorldPosition(new Vector3()).sub(p).normalize();
        const axis = new Vector3().crossVectors(dir, toAxis).normalize();
        const base = jb.quaternion.clone();
        // How far the next joint stands off the wall with this joint turned `theta` toward the axis.
        const gap = (theta: number): number => {
          jb.quaternion.copy(base);
          turnBone(jb, axis, theta);
          const c = g.worldToLocal(cb.getWorldPosition(_a));
          return Math.hypot(c.x, c.z) - (cup.radiusAt(c.y) + thick);
        };
        let lo = -1.2;
        let hi = Math.min(1.7, dir.angleTo(toAxis));
        if (gap(lo) <= 0) gap(lo); // touching even straightened out
        else if (gap(hi) >= 0) gap(hi); // cannot reach the wall: curled as far as it goes
        else {
          for (let k = 0; k < 18; k++) { const mid = (lo + hi) / 2; if (gap(mid) > 0) lo = mid; else hi = mid; }
          gap(hi);
        }
        fingers.push({ bone: jb, q: jb.quaternion.clone() });
      }
    }
    return fingers;
  }

  /**
   * Seats the NPC's cup on the first posed frame: in the hand that comes nearest the mouth over the playing clip (a
   * drinking clip lifts one), else the right; fingers closed round it. Then each frame the fingers keep their grip.
   */
  /** Turns the wrist so the cup stands `amount` of the way upright (at most 1.15 rad of it). */
  private levelByWrist(amount: number): void {
    this.tipCup(_drink.set(0, 1, 0), amount, 1.15);
  }

  /** Turns the wrist so the cup's axis (foot to rim) swings `w` of the way toward `want` (at most `max` rad). */
  private tipCup(want: Vector3, w: number, max = Math.PI): void {
    if (!this.offHand || !this.cupPivot || w <= 0.001) return;
    this.cupPivot.updateWorldMatrix(true, false);
    _a.set(0, 1, 0).applyQuaternion(this.cupPivot.getWorldQuaternion(_q));
    const angle = _a.angleTo(want);
    if (angle < 1e-3) return;
    _ax.crossVectors(_a, want).normalize();
    this.turn(this.offHand, _ax, Math.min(angle, max) * w);
  }

  /** Rolls the cup hand about the forearm by `angle`, the way that brings the rim toward the sword hand. */
  private pourByWrist(angle: number): void {
    const fore = this.bones?.lForeArm;
    if (!this.offHand || !this.hand || !this.cup || !fore || angle <= 0) return;
    const wrist = this.offHand.getWorldPosition(_a);
    const along = _ax.copy(wrist).sub(fore.getWorldPosition(_b)).normalize();
    const rim = this.cup.group.localToWorld(_t.set(0, this.cup.height, 0)).sub(wrist);
    const toBlade = this.hand.getWorldPosition(_b).sub(wrist);
    const sign = Math.sign(_mouth.crossVectors(along, rim).dot(toBlade)) || 1;
    this.turn(this.offHand, along, angle * sign);
  }

  /** Turns `bone` so the cup's rim swings toward `target` (one step of a CCD reach), by `w` of the way. */
  private reach(bone: Object3D | null, target: Vector3, w: number): void {
    if (!bone || !this.cup) return;
    const rim = this.cup.group.localToWorld(_rim.set(0, this.cup.height, 0));
    const p = bone.getWorldPosition(_a);
    const from = _b.copy(rim).sub(p).normalize();
    const to = _t.copy(target).sub(p).normalize();
    _q.setFromUnitVectors(from, to);
    const angle = 2 * Math.acos(Math.min(1, _q.w));
    if (angle < 1e-4) return;
    const sin = Math.sqrt(Math.max(1e-9, 1 - _q.w * _q.w));
    _ax.set(_q.x / sin, _q.y / sin, _q.z / sin);
    this.turn(bone, _ax, angle * w);
  }

  /** A drop of lean poured from the cup's rim (it falls onto the blade below). */
  private pourDrop(): void {
    if (!this.cup) return;
    const d = this.freeDrop();
    if (!d) return;
    this.cup.group.localToWorld(d.s.position.set(0, this.cup.height * 0.95, 0));
    d.v.set((Math.random() - 0.5) * 0.3, -0.6, (Math.random() - 0.5) * 0.3);
  }

  /** A drop of lean flung over the rim on `dir`'s side (the cup-hand flick). */
  private spillDrop(dir: Vector3): void {
    if (!this.cup) return;
    const d = this.freeDrop();
    if (!d) return;
    this.cup.group.localToWorld(d.s.position.set(0, this.cup.height * 0.97, 0)).addScaledVector(dir, this.cup.radiusAt(this.cup.height) * 0.8);
    d.v.copy(dir).multiplyScalar(1.1 + Math.random() * 0.7);
    d.v.x += (Math.random() - 0.5) * 0.35;
    d.v.z += (Math.random() - 0.5) * 0.35;
    d.v.y += 0.9 + Math.random() * 0.6;
  }

  private freeDrop(): { s: Sprite; v: Vector3; age: number } | null {
    let d = this.flung.find((x) => !x.s.visible) ?? null;
    if (!d && this.flung.length < 60) {
      const s = glowSprite(0xb36bff, 0.07, 0.95, true);
      this.fx.add(s);
      d = { s, v: new Vector3(), age: 0 };
      this.flung.push(d);
    }
    if (d) { d.age = 0; d.s.visible = true; }
    return d;
  }

  /**
   * Sir Aldric's moonsap cyclone (his burst): the cup tipped over the raised sword, then the spin, arms out and the
   * blade level, flinging lean off its tip; afterwards he unwinds to face forward again.
   */
  private animateCyclone(pose: RigPose, dt: number): void {
    const m = this.model;
    const t = pose.burst?.kind === 'cyclone' ? pose.burst.t : -1;
    for (const d of this.flung) {
      if (!d.s.visible) continue;
      d.age += dt;
      if (d.age > 0.9) { d.s.visible = false; continue; }
      d.v.y -= 9.8 * dt;
      d.s.position.addScaledVector(d.v, dt);
      d.s.material.opacity = 0.95 * (1 - d.age / 0.9);
    }
    for (const g of this.bladeGlows) g.material.opacity += ((t >= CYCLONE.pour * 0.6 ? 0.6 : 0) - g.material.opacity) * Math.min(1, dt * 6);
    if (!m || !this.bones) return;
    if (t < 0) {
      // Unwind to the nearest whole turn, then rest.
      if (this.spin !== 0) {
        const goal = Math.round(this.spin / (Math.PI * 2)) * Math.PI * 2;
        this.spin += (goal - this.spin) * Math.min(1, dt * 10);
        if (Math.abs(goal - this.spin) < 0.01) this.spin = 0;
        m.root.rotation.y = this.spin % (Math.PI * 2);
      }
      return;
    }
    const bn = this.bones;
    m.root.updateWorldMatrix(true, true);
    m.frame.getWorldQuaternion(_fq);
    LATERAL.set(1, 0, 0).applyQuaternion(_fq);
    FORWARD.set(0, 0, 1).applyQuaternion(_fq);
    if (t < CYCLONE.pour) {
      // The sword held out level in front, the cup raised above it.
      const w = Math.min(1, t / 0.25) * Math.min(1, (CYCLONE.pour - t) / 0.12 + 0.3);
      this.aim(bn.rArm, bn.rForeArm, _t.set(-0.24, 1.22, 0.22), w);
      this.aim(bn.rForeArm, this.hand, _t.set(-0.08, 1.2, 0.5), w);
      this.aim(bn.lArm, bn.lForeArm, _t.set(0.24, 1.36, 0.2), w);
      this.aim(bn.lForeArm, this.offHand, _t.set(0.04, 1.5, 0.46), w);
      return;
    }
    const s = t - CYCLONE.pour;
    const ramp = Math.min(1, s / 0.35) * Math.max(0, Math.min(1, (CYCLONE.spin - s) / 0.35));
    this.spin += dt * 15 * ramp;
    m.root.rotation.y = this.spin % (Math.PI * 2);
    // Arms out like a top: the sword arm level, the cup arm a little lower.
    this.turn(bn.rArm, FORWARD, -1.25 * ramp);
    this.turn(bn.lArm, FORWARD, 0.95 * ramp);
    // Lean flung off the blade's tip, out along the turn.
    if (ramp > 0.5 && Math.random() < 0.85 && this.weaponTips(_a, _b)) {
      const d = this.freeDrop();
      if (d) {
        d.s.position.copy(_b);
        const ox = _b.x - this.root.position.x;
        const oz = _b.z - this.root.position.z;
        d.v.set(-oz * 4 + ox * 2.5, 1.5 + Math.random() * 1.5, ox * 4 + oz * 2.5);
      }
    }
  }

  /**
   * Wren's mushroom: a small purple one, pinched by its stem between his thumb and forefinger (hidden between snacks;
   * placed each frame, see pinch).
   */
  private attachShroom(gltf: GLTF): void {
    if (!this.model || !this.hand) return;
    const rig = new ModelRig('purple-mushroom', gltf);
    this.model.root.updateWorldMatrix(true, true);
    const ws = new Vector3();
    this.hand.getWorldScale(ws);
    const holder = new Group();
    holder.scale.setScalar(SHROOM.size / rig.height / Math.max(1e-4, ws.y));
    this.shroomLen = SHROOM.size / Math.max(1e-4, ws.y);
    this.shroomH = rig.height;
    holder.add(rig.root);
    // It glows, as the kingdom's mushrooms do (its own materials, lit by its own colours): a dark purple thing a hand
    // long was lost against his jerkin at night.
    rig.root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const lit = (mesh.material as MeshStandardMaterial).clone();
      lit.emissive = new Color(0xffffff); lit.emissiveMap = lit.map; lit.emissiveIntensity = 0.85;
      mesh.material = lit;
    });
    holder.visible = false;
    this.hand.add(holder);
    this.shroom = holder;
  }

  /**
   * Wren between fights: she stands easy (the calm first frame of her idle, breathing), and every so often takes a
   * psychedelic mushroom up in his fingers, eats it, and sparkles a little for a while after (its beats: Snack).
   */
  private animateSnack(pose: RigPose, dt: number): void {
    const m = this.model;
    if (!m || m.id !== 'archer' || !this.bones) return;
    const bn = this.bones;
    const calm = pose.mode === 'ground' && pose.attack === undefined && !pose.charging && pose.speed < 0.3 && !pose.hurt && !pose.dodge && !pose.dead;
    m.root.updateWorldMatrix(true, true);
    m.frame.getWorldQuaternion(_fq);
    LATERAL.set(1, 0, 0).applyQuaternion(_fq);
    FORWARD.set(0, 0, 1).applyQuaternion(_fq);
    UP.set(0, 1, 0).applyQuaternion(_fq);
    if (calm) {
      // Breathing and a slow look around on the held pose; the right arm hangs (the snack takes it from there).
      const rest = snackRest(this.snack ? this.snack.t : null);
      if (rest > 0.01) {
        this.aim(bn.rArm, bn.rForeArm, _t.set(SHROOM.restElbow[0], SHROOM.restElbow[1], SHROOM.restElbow[2]), rest);
        this.aim(bn.rForeArm, this.hand, _t.set(SHROOM.restHand[0], SHROOM.restHand[1], SHROOM.restHand[2]), rest);
      }
      const t = this.flightTime;
      this.turn(bn.spine, LATERAL, Math.sin(t * 1.6) * 0.025);
      this.turn(bn.neck, UP, Math.sin(t * 0.37) * 0.25);
      this.turn(bn.hips, FORWARD, Math.sin(t * 0.5) * 0.03);
    }
    if (!this.snack) this.relaxHands(pose);
    if (!this.snack) {
      this.snackIn -= dt;
      // (No rustle of the pouch: the mushroom is in his fingers already, his hand never goes to the bag.)
      if (this.snackIn <= 0 && calm) this.snack = { t: 0 };
      if (this.snackIn <= 0) this.snackIn = SHROOM.every[0] + Math.random() * (SHROOM.every[1] - SHROOM.every[0]);
    }
    if (this.snack) {
      const sn = this.snack;
      sn.t += dt;
      const sp = snackPose(sn.t);
      if (!calm || sp.done) { this.snack = null; if (this.shroom) this.shroom.visible = false; }
      else {
        const t = sn.t;
        const { w, up } = sp;
        const at = (a: readonly number[], b: readonly number[]) => _t.set(a[0] + (b[0] - a[0]) * up, a[1] + (b[1] - a[1]) * up, a[2] + (b[2] - a[2]) * up);
        // The mushroom is in his fingers as the hand comes up before his chest (no fumbling at the pouch: see Snack);
        // then up to his mouth, where the hand stays while he chews.
        this.aim(bn.rArm, bn.rForeArm, at(SNACK.heldElbow, SHROOM.mouthElbow), w);
        this.aim(bn.rForeArm, this.hand, at(SNACK.held, SHROOM.mouth).add(_b.set(0, sp.chew * 0.012, 0)), w);
        if (sp.chew !== 0) this.turn(bn.head, LATERAL, sp.chew * 0.05);
        this.relaxHands(pose);
        this.pinch(w);
        if (this.shroom) {
          this.shroom.visible = sp.shown;
          // Bitten down as he eats.
          this.shroom.scale.y = Math.abs(this.shroom.scale.x) * sp.left;
          // Up at her mouth, the cap (not the hand) meets her lips from below, the mushroom tipped up toward them so
          // the hand stays under her chin and the bite shows: the arm is turned until the cap is there.
          if (up > 0.02 && bn.head) {
            const mouth = bn.head.getWorldPosition(_mouth).addScaledVector(UP, SHROOM.bite.up).addScaledVector(FORWARD, SHROOM.bite.fwd);
            const toLips = _drink2.copy(UP).multiplyScalar(Math.cos(SHROOM.biteTilt)).addScaledVector(FORWARD, -Math.sin(SHROOM.biteTilt));
            for (let pass = 0; pass < 3; pass++) {
              this.pinch(w, toLips, up);
              for (const b of [bn.rArm, bn.rForeArm]) this.reachWith(b, this.shroomTip(), mouth, up * w);
            }
            this.pinch(w, toLips, up);
          }
        }
        if (t > SNACK.gone && this.tripLeft <= 0) { this.tripLeft = 6; this.voice?.munch?.(); }
      }
    }
    // After a mushroom: little rainbow sparkles drift around her head for a while.
    this.tripLeft = Math.max(0, this.tripLeft - dt);
    const head = bn.head;
    if (!head) return;
    head.getWorldPosition(_mouth);
    const T = this.flightTime;
    this.sparkles.forEach((sp, i) => {
      const on = this.tripLeft > 0;
      sp.visible = on;
      if (!on) return;
      const a = T * (0.8 + (i % 3) * 0.35) + i * 0.9;
      const r = 0.22 + (i % 4) * 0.05;
      sp.position.set(_mouth.x + Math.cos(a) * r, _mouth.y + 0.12 + Math.sin(T * 2 + i) * 0.1, _mouth.z + Math.sin(a) * r);
      sp.material.color.setHSL((T * 0.25 + i / 14) % 1, 0.9, 0.62);
      sp.material.opacity = Math.min(1, this.tripLeft / 1.5) * (0.5 + 0.5 * Math.sin(T * 6 + i * 2));
      sp.scale.setScalar(0.05 + 0.03 * Math.sin(T * 4 + i));
    });
  }

  /** A hand or finger bone of this body (`digit('RightHandIndex1')`), cached. */
  private digit(name: string): Object3D | null {
    if (!this.digits.has(name)) this.digits.set(name, this.model?.bone(new RegExp(`${name}$`, 'i')) ?? null);
    return this.digits.get(name)!;
  }

  /**
   * Eases every finger toward the bind pose (see HAND), then brings the fingers side by side: the bind pose spreads
   * them, and her low-poly hand then splits in two clumps.
   */
  private relaxHands(pose: RigPose): void {
    const keep = pose.attack !== undefined ? HAND.keepShot : HAND.keep;
    for (const f of this.fingerRest) {
      if (!f.held) { f.clip.copy(f.bone.quaternion); f.held = true; }
      f.bone.quaternion.copy(f.rest).slerp(f.clip, keep);
    }
    if (!this.fingerRest.length) return;
    this.model?.root.updateWorldMatrix(true, true);
    for (const side of ['Left', 'Right']) {
      const d = (n: string) => this.digit(`${side}Hand${n}`);
      const hand = d('');
      const i1 = d('Index1');
      const p1 = d('Pinky1');
      const m1 = d('Middle1');
      const m2 = d('Middle2');
      if (!hand || !i1 || !p1 || !m1 || !m2) continue;
      // The palm's normal, and the middle finger's line in the palm's plane.
      const n = _q2v.copy(i1.getWorldPosition(_a)).sub(p1.getWorldPosition(_b)).cross(_t.copy(m1.getWorldPosition(_a)).sub(hand.getWorldPosition(_b))).normalize();
      const mid = _drink2.copy(m2.getWorldPosition(_a)).sub(m1.getWorldPosition(_b));
      mid.addScaledVector(n, -mid.dot(n)).normalize();
      for (const f of ['Index', 'Ring', 'Pinky']) {
        const f1 = d(f + '1');
        const f2 = d(f + '2');
        if (!f1 || !f2) continue;
        const dir = _rim.copy(f2.getWorldPosition(_a)).sub(f1.getWorldPosition(_b));
        dir.addScaledVector(n, -dir.dot(n)).normalize();
        const angle = Math.atan2(_t.crossVectors(dir, mid).dot(n), dir.dot(mid));
        turnBone(f1, n, angle * HAND.close);
      }
    }
  }

  /**
   * Wren's right hand pinching the mushroom by its stem (`w` of the way): the thumb's and forefinger's tips brought
   * together, and the mushroom set between them, its cap out past the fingertips.
   */
  private pinch(w: number, along: Vector3 | null = null, k = 0): void {
    const m = this.model;
    const hand = this.hand;
    if (!m || !hand || w <= 0.01) return;
    const b = (n: string) => this.digit(`RightHand${n}`);
    const thumb = [b('Thumb1'), b('Thumb2'), b('Thumb3'), b('Thumb4')];
    const index = [b('Index1'), b('Index2'), b('Index3'), b('Index4')];
    if (thumb.some((x) => !x) || index.some((x) => !x)) return;
    m.root.updateWorldMatrix(true, true);
    // They meet halfway, either side of the stem.
    const tipT = thumb[3]!.getWorldPosition(_a);
    const tipI = index[3]!.getWorldPosition(_b);
    const meet = _drink.copy(tipT).add(tipI).multiplyScalar(0.5);
    const across = _pinchAcross.copy(tipT).sub(tipI);
    if (across.lengthSq() < 1e-8) across.set(0, 1, 0); else across.normalize();
    const atThumb = _pinchT.copy(meet).addScaledVector(across, SHROOM.stem);
    const atIndex = _pinchI.copy(meet).addScaledVector(across, -SHROOM.stem);
    for (let pass = 0; pass < 3; pass++) {
      for (const j of thumb.slice(0, 3)) this.reachWith(j, thumb[3]!.getWorldPosition(_rim), atThumb, w);
      for (const j of index.slice(0, 3)) this.reachWith(j, index[3]!.getWorldPosition(_rim), atIndex, w);
    }
    if (!this.shroom) return;
    // The stem between the pads, a third of the way up; the mushroom points out of the fist, past the fingertips.
    const pinchAt = _pinch.copy(hand.worldToLocal(thumb[3]!.getWorldPosition(_a).add(index[3]!.getWorldPosition(_b)).multiplyScalar(0.5)));
    const out = _t.copy(pinchAt).normalize();
    // (Turned `k` of the way to point along the world direction `along`.)
    if (along && k > 0) {
      const there = hand.worldToLocal(hand.localToWorld(_a.copy(pinchAt)).add(along)).sub(pinchAt).normalize();
      out.lerp(there, k).normalize();
    }
    this.shroom.quaternion.setFromUnitVectors(_b.set(0, 1, 0), out);
    this.shroom.position.copy(pinchAt).addScaledVector(out, -this.shroomLen * 0.3);
  }

  /** The top of the mushroom's cap, world space (the holder's scale carries the bites taken). */
  private shroomTip(): Vector3 {
    const s = this.shroom!;
    s.updateWorldMatrix(true, false);
    return s.localToWorld(_ax.set(0, this.shroomH, 0));
  }

  /** Turns `bone` so the world point `effector` (carried by it) swings toward `target`, `w` of the way (one CCD step). */
  private reachWith(bone: Object3D | null, effector: Vector3, target: Vector3, w: number): void {
    if (!bone) return;
    const p = bone.getWorldPosition(_a);
    const from = _b.copy(effector).sub(p).normalize();
    const to = _t.copy(target).sub(p).normalize();
    const angle = from.angleTo(to);
    if (angle < 1e-4) return;
    this.turn(bone, _q2v.crossVectors(from, to).normalize(), angle * w);
  }

  /** Wren's bow in her left hand (on foot); in the air she shoots off the bow she rides. */
  private attachHeldBow(id: string, gltf: GLTF): void {
    if (!this.model || !this.offHand) return;
    this.model.root.updateWorldMatrix(true, true);
    const ws = new Vector3();
    this.offHand.getWorldScale(ws);
    const make = (): Group => {
      const rig = new ModelRig(id, gltf);
      const pivot = new Group();
      pivot.position.set(HELD_BOW.x, HELD_BOW.y, HELD_BOW.z);
      pivot.rotation.set(HELD_BOW.rx, HELD_BOW.ry, HELD_BOW.rz);
      rig.root.position.y = HELD_BOW.slide;
      pivot.add(rig.root);
      const holder = new Group();
      holder.scale.setScalar(1 / Math.max(1e-4, ws.y));
      holder.add(pivot);
      this.offHand!.add(holder);
      return holder;
    };
    this.heldBow = make();
    // Slung across the back: mounted on the chest bone, solved from the pose it has now (upright, at load).
    const chest = this.model.bone(/spine2$/i);
    if (chest) {
      const frameQ = this.model.frame.getWorldQuaternion(new Quaternion());
      const y = STOWED_BOW.along.clone();
      const x = new Vector3(0, 0, 1).sub(y.clone().multiplyScalar(y.z)).normalize(); // string toward her back
      const z = new Vector3().crossVectors(x, y);
      const want = frameQ.multiply(new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)));
      const chestQ = chest.getWorldQuaternion(new Quaternion());
      const cs = new Vector3();
      chest.getWorldScale(cs);
      const holder = new Group();
      holder.scale.setScalar(1 / Math.max(1e-4, cs.y));
      const pivot = new Group();
      pivot.position.copy(chest.worldToLocal(this.model.frame.localToWorld(STOWED_BOW.at.clone()))).multiplyScalar(cs.y);
      pivot.quaternion.copy(chestQ.invert().multiply(want));
      const rig = new ModelRig(id, gltf);
      rig.root.position.y = HELD_BOW.slide;
      pivot.add(rig.root);
      holder.add(pivot);
      chest.add(holder);
      this.stowedBow = holder;
    }
  }

  /** The ridden staff or bow, hidden until the hero takes off. */
  private attachRide(id: string, gltf: GLTF, at: RideProp): void {
    if (!this.model) return;
    const rig = new ModelRig(id, gltf);
    const pivot = new Group();
    pivot.position.set(at.x, at.y, at.z);
    pivot.rotation.set(at.rx, at.ry, at.rz);
    rig.root.position.y = at.slide;
    pivot.add(rig.root);
    // A wisp of the hero's colour trails from the staff's back end (a bow, held crosswise, has no back end).
    let glow: Sprite | null = null;
    if (id === 'staff') {
      glow = glowSprite(this.def.accent, 0.7, 0.0, true);
      glow.position.set(0, at.slide + 0.05, 0);
      pivot.add(glow);
    }
    pivot.visible = false;
    this.model.root.add(pivot);
    this.ride = pivot;
    this.rideGlow = glow;
  }

  /**
   * Flight on top of the clip: Orlan leans over his staff, Wren sits on her bow (thighs forward, shins down),
   * Sir Aldric tips into a glide with his arms out and his cape streaming. `f` is the eased flight amount.
   */
  private flyPose(pose: RigPose, dt: number): void {
    const m = this.model;
    if (!m) return;
    const target = pose.mode === 'fly' ? 1 : 0;
    this.flight += (target - this.flight) * Math.min(1, dt * (target ? 5 : 7));
    if (this.flight < 0.002) this.flight = 0;
    const f = this.flight;
    this.flightTime += dt;
    const ride = RIDE[this.def.weapon];
    // The body itself is near horizontal when gliding, so the cape only lifts a little off the back and flutters;
    // running on foot swings it back with speed.
    if (this.capeLift) this.capeLift.value = f > 0.05 ? 0.12 + f * 0.18 : Math.min(0.35, pose.speed * 0.045);
    if (this.ride) {
      this.ride.visible = f > 0.05;
      this.ride.scale.setScalar(Math.min(1, f * 1.4));
      if (this.rideGlow) this.rideGlow.material.opacity = f * (0.45 + Math.sin(this.flightTime * 9) * 0.15);
    }
    // Wren's bow is in her hand on foot and under her in the air (she shoots off it from there).
    const shooting = pose.attack !== undefined || Math.abs(this.shotTurn) > 0.25;
    if (this.heldBow) this.heldBow.visible = f <= 0.05 && shooting;
    if (this.stowedBow) this.stowedBow.visible = f <= 0.05 && !shooting;
    if (f === 0) {
      // On foot: a clip-driven body stands upright at its origin; a static robe keeps its own bob (driveStaticModel).
      if (m.hasClips) { m.root.rotation.x = 0; m.root.position.set(0, 0, 0); }
      return;
    }
    const bob = Math.sin(this.flightTime * 2.2) * 0.06 * f;
    if (ride === 'cape') {
      // Tip forward about the hips so the feet trail behind.
      const a = 1.32 * f;
      const hip = 0.95;
      m.root.rotation.x = a;
      m.root.position.set(0, hip * (1 - Math.cos(a)) + bob, -hip * Math.sin(a));
    } else if (ride === 'float') {
      // Upright, floating a hand's breadth higher than on foot, rocking gently.
      m.root.rotation.x = 0.05 * f;
      m.root.rotation.z = Math.sin(this.flightTime * 1.3) * 0.035 * f;
      m.root.position.set(0, 0.28 * f + bob * 1.5, 0);
    } else {
      m.root.rotation.x = 0.08 * f;
      m.root.position.set(0, 0.18 * f + bob, 0);
    }
    if (!this.bones) return;
    const bn = this.bones;
    m.root.updateWorldMatrix(true, true);
    m.frame.getWorldQuaternion(_fq);
    LATERAL.set(1, 0, 0).applyQuaternion(_fq);
    FORWARD.set(0, 0, 1).applyQuaternion(_fq);
    if (ride === 'cape') {
      // Arms out to glide; the cup arm carries the cup at the chest (animateCup), the sword arm swings in a strike.
      if (!this.cup) { this.turn(bn.lArm, FORWARD, 0.95 * f); this.turn(bn.lArm, LATERAL, 0.35 * f); }
      const strike = pose.attack !== undefined ? 1 - smooth((pose.attack - 0.8) / 0.2) : 0;
      this.turn(bn.rArm, FORWARD, -0.95 * f * (1 - strike));
      this.turn(bn.rArm, LATERAL, 0.35 * f * (1 - strike));
      this.turn(bn.neck, LATERAL, -0.55 * f);
      this.turn(bn.head, LATERAL, -0.5 * f);
      // The legs trail loosely: knees a little bent, each swinging gently out of step with the other.
      const t = this.flightTime;
      this.turn(bn.lUpLeg, LATERAL, (0.1 + Math.sin(t * 1.9) * 0.06) * f);
      this.turn(bn.rUpLeg, LATERAL, (0.06 + Math.sin(t * 1.9 + 2.2) * 0.06) * f);
      this.turn(bn.lLeg, LATERAL, (0.32 + Math.sin(t * 1.9 + 0.7) * 0.1) * f);
      this.turn(bn.rLeg, LATERAL, (0.22 + Math.sin(t * 1.9 + 2.9) * 0.1) * f);
    } else if (ride !== 'float') {
      if (this.shotTurn !== 0) {
        // A shot from the saddle: the twist spreads over the three spine bones.
        UP.set(0, 1, 0).applyQuaternion(_fq);
        for (const b of [bn.spine0, bn.spine, bn.spine2]) this.turn(b, UP, (this.shotTurn * f) / 3);
      }
      // Astride the bow: thighs forward and apart, shins hanging, leaning over the front limb with both hands on it.
      const s = this.seat;
      this.turn(bn.lUpLeg, LATERAL, s.thigh * f);
      this.turn(bn.rUpLeg, LATERAL, s.thigh * f);
      this.turn(bn.lUpLeg, FORWARD, s.spread * f);
      this.turn(bn.rUpLeg, FORWARD, -s.spread * f);
      this.turn(bn.lLeg, LATERAL, s.knee * f);
      this.turn(bn.rLeg, LATERAL, s.knee * f);
      this.turn(bn.spine, LATERAL, s.lean * f);
      // Both hands on the front limb; a shot draws the string back from it (the arrow leaves the bow under her).
      const draw = pose.attack !== undefined ? smooth(pose.attack / 0.45) * (1 - smooth((pose.attack - 0.6) / 0.3)) : 0;
      for (const side of [1, -1]) {
        const [arm, fore, hand] = side > 0 ? [bn.lArm, bn.lForeArm, this.offHand] : [bn.rArm, bn.rForeArm, this.hand];
        const d = side < 0 ? draw : 0;
        this.aim(arm, fore, _t.set(s.elbow[0] * side - 0.1 * d, s.elbow[1] + 0.18 * d, s.elbow[2] - 0.2 * d), f);
        this.aim(fore, hand, _t.set(s.grip[0] * side - 0.1 * d, s.grip[1] + 0.22 * d, s.grip[2] - 0.32 * d), f);
      }
    }
  }

  /** Parents a weapon model to the hand bone at the registry grip, compensating the skeleton's scale. */
  private attachProp(id: string, gltf: GLTF): void {
    const parent = this.hand ?? this.anchor;
    if (!parent || !this.model) return;
    const rig = new ModelRig(id, gltf);
    const grip = MODELS[id]?.grip ?? { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, slide: 0 };
    const pivot = new Group();
    pivot.position.set(grip.x, grip.y, grip.z);
    pivot.rotation.set(grip.rx, grip.ry, grip.rz);
    rig.root.position.y = grip.slide;
    pivot.add(rig.root);
    if (id === 'greatsword') {
      // Lean along the blade (tip at the bottom of the upright model, the guard about 1 m up), lit for the cyclone.
      for (const y of [0.12, 0.38, 0.64, 0.9]) {
        const g = glowSprite(0xb36bff, 0.32, 0, true);
        g.position.y = y;
        rig.root.add(g);
        this.bladeGlows.push(g);
      }
    }
    const holder = new Group();
    holder.add(pivot);
    this.model.root.updateWorldMatrix(true, true);
    const ws = new Vector3();
    parent.getWorldScale(ws);
    this.propBase = 1 / Math.max(1e-4, ws.y);
    holder.scale.setScalar(0.001);
    holder.visible = false;
    parent.add(holder);
    this.prop = holder;
    this.propRig = rig;
    if (this.weaponGlow !== null) this.setWeaponGlow(this.weaponGlow);
  }

  /**
   * A hero's weapon prop is always in the hand (scaled in once, when it loads; put away only on a wall or in the
   * water). Any other body that owns one (a companion, the Stream's witches) draws it for the swing and puts it away
   * after, as it always did: useModel loads the prop for every body with a right hand, so an NPC's staff or greatsword
   * must stay hidden through its sit, drink, stir and fish poses. A boneless body also swings it, the thrust landing
   * on the move's measured strike.
   */
  private animateProp(pose: RigPose, dt: number): void {
    if (!this.prop) return;
    // (Put away while his sword hand holds a mob.)
    const stowed = pose.mode === 'climb' || pose.mode === 'swim' || (pose.holding ?? 0) > 0;
    const want = stowed ? 0 : this.hero || pose.attack !== undefined ? 1 : 0;
    this.propShown += (want - this.propShown) * Math.min(1, dt * (want ? 14 : 6));
    const s = this.propBase * Math.max(0.001, this.propShown);
    this.prop.scale.setScalar(s);
    this.prop.visible = this.propShown > 0.03;
    if (this.anchor) {
      // Drawn upright at the side, then levelled at the target for the strike and held while the bolt flies.
      const cut = this.hero ? moveCut(this.hero, pose.attackKind, pose.spellId) : null;
      const strike = cut ? cutStrike(cut) : 0.45;
      const a = pose.attack ?? 1;
      const raise = a < strike * 0.55 ? a / (strike * 0.55) : a < 0.75 ? 1 : 1 - (a - 0.75) / 0.25;
      const thrust = Math.sin(Math.min(1, a / strike) * Math.PI * 0.5);
      const target = pose.attack === undefined ? 0 : 0.25 + raise * 0.95 * thrust;
      this.anchor.rotation.x += (target - this.anchor.rotation.x) * Math.min(1, dt * 18);
      this.anchor.position.y = (MODELS[this.model?.id ?? '']?.hand?.y ?? 1) + raise * 0.12;
    }
  }

  /**
   * World position a projectile leaves from: the staff's crystal, the bow hand, or a point in front of the chest.
   * Null until the body has loaded.
   */
  muzzle(out: Vector3): Vector3 | null {
    if (!this.model) return null;
    if (this.propRig && this.prop && this.def.weapon === 'staff') {
      this.prop.updateWorldMatrix(true, true);
      // The prop is scaled to `height` with its feet at 0; the knob sits at the top.
      return this.propRig.root.localToWorld(out.set(0, this.propRig.height * 0.97, 0));
    }
    // Riding her bow, Wren's arrows leave from the bow under her.
    if (this.def.weapon === 'bow' && this.ride && this.flight > 0.5) {
      this.ride.updateWorldMatrix(true, false);
      return this.ride.localToWorld(out.set(0, 0, 0)).add(_b.set(0, -0.15, 0));
    }
    const hand = this.def.weapon === 'bow' ? this.offHand ?? this.hand : this.hand;
    if (hand) { hand.updateWorldMatrix(true, false); return hand.getWorldPosition(out); }
    this.root.updateWorldMatrix(true, false);
    return out.set(0, 1.3, 0.6).applyMatrix4(this.root.matrixWorld);
  }

  /**
   * A boneless model (the wizard's closed robe): hovers along instead of walking, sways while idle, leans into
   * casts, and tips over when dead. The hem itself flutters in the vertex shader (patchRobeWind).
   */
  private driveStaticModel(m: ModelRig, pose: RigPose, dt: number): void {
    const r = m.root;
    this.staticPhase += dt * (pose.speed > 0.3 ? 5.5 : 1.1);
    const t = this.staticPhase;
    let bob = Math.sin(t) * 0.012;
    // A slow, loose sway from side to side (Orlan is a little high), stronger while he walks.
    let lean = Math.sin(t * 0.5) * 0.025;
    let tilt = 0;
    let drift = Math.sin(t * 0.5 - 0.6) * 0.015;
    let wobble = Math.sin(t * 0.31) * 0.03;
    let scaleY = 1 + Math.sin(t * 0.9) * 0.008;
    if (pose.speed > 0.3) {
      bob = Math.abs(Math.sin(t)) * 0.05;
      lean = Math.sin(t * 0.5) * 0.1;
      drift = Math.sin(t * 0.5 - 0.6) * 0.06;
      wobble = Math.sin(t * 0.31) * 0.1;
      tilt = 0.05;
    }
    if (pose.mode === 'air') { bob = 0.1; lean = 0; tilt = -0.15; }
    if (pose.mode === 'fly') { bob = 0; lean = 0; drift = 0; wobble = 0; }
    // Orlan floats up a wall rather than climbing it: leaning back from the rock, rising in slow surges, robe swaying,
    // a glow under his hem.
    const climbing = pose.mode === 'climb';
    if (climbing) {
      const rate = Math.abs(pose.climbRate ?? 0);
      this.staticPhase += dt * rate * 1.5;
      bob = Math.sin(t * 2.2) * (0.03 + rate * 0.03);
      lean = Math.sin(t * 0.7) * 0.06;
      drift = 0;
      wobble = Math.sin(t * 0.5) * 0.05;
      tilt = -0.12;
    }
    if (!this.climbGlow && climbing) { this.climbGlow = glowSprite(0x8b3dff, 1.1, 0.55, true); this.climbGlow.position.set(0, 0.05, 0); r.parent?.add(this.climbGlow); }
    if (this.climbGlow) this.climbGlow.visible = climbing;
    // Orlan's robe floats him: a slow bob, leaning into the stroke.
    if (pose.mode === 'swim') { bob = Math.sin(t * 0.8) * 0.05; lean = Math.sin(t * 0.4) * 0.04; drift = 0; tilt = pose.speed > 0.3 ? 0.12 : 0.03; }
    if (pose.attack !== undefined) {
      // Leans into the cast: wound up until the move's measured strike (HERO_CLIPS.wizard), then thrown forward.
      const cut = this.hero ? moveCut(this.hero, pose.attackKind, pose.spellId) : null;
      const strike = cut ? cutStrike(cut) : 0.3;
      const a = pose.attack;
      const windup = a < strike ? a / strike : 1 - (a - strike) / Math.max(0.05, 1 - strike);
      lean = 0.18 * windup - 0.28 * (1 - windup) * (a > strike ? 1 : 0);
      scaleY = 1 + windup * 0.04;
    }
    // Landing: a dip and a squash that spring back.
    if (pose.landed !== undefined && pose.landed < 0.3) { const k = 1 - pose.landed / 0.3; bob -= 0.08 * k; scaleY *= 1 - 0.05 * k; }
    // A hit rocks him back; a dodge leans him into the dash; down, he keels over backwards and stays there.
    if (pose.hurt && pose.hurt.t < 0.35) { const k = 1 - pose.hurt.t / 0.35; tilt -= (pose.hurt.big ? 0.35 : 0.18) * k; bob -= 0.03 * k; }
    if (pose.dodge && pose.dodge.t < 0.5) tilt += 0.3 * Math.sin((pose.dodge.t / 0.5) * Math.PI);
    let ease = 8;
    if (pose.dead) { tilt = -1.45; bob = -0.25; lean = 0; wobble = 0; drift = 0; ease = 3; }
    r.position.y = bob;
    r.position.x += (drift - r.position.x) * Math.min(1, dt * 6);
    r.rotation.z += (lean - r.rotation.z) * Math.min(1, dt * 6);
    r.rotation.y += (wobble - r.rotation.y) * Math.min(1, dt * 6);
    r.rotation.x += (tilt - r.rotation.x) * Math.min(1, dt * ease);
    r.scale.set(1, scaleY, 1);
    // The hem blows harder while he moves.
    const wind = pose.speed > 0.3 || pose.mode === 'fly' ? 0.09 : 0.05;
    for (const u of this.robeWinds) u.value += (wind - u.value) * Math.min(1, dt * 4);
    m.update(dt);
    this.smoke?.update(dt, pose.speed > 0.3);
  }

  /** A hero's cut, registered on the body on first use (`hero:<id>`); null when its source clip is not on this body. */
  private heroCut(id: string, src: ClipCut): string | null {
    return this.model?.cut(`hero:${id}`, src) ? `hero:${id}` : null;
  }

  /**
   * The clip key a swing or cast of `kind` plays on this body: the hero's measured cut (heroClips.ts), or the plain
   * registry clip for an NPC body (a witch's cast, a companion's swing).
   */
  private moveKey(kind: RigPose['attackKind'], spellId?: string): string {
    const hero = this.hero;
    const generic = kind === 'heavy' ? 'heavy' : kind === 'skill' || kind === 'burst' || kind === 'spell' ? 'cast' : 'attack';
    if (!hero) return generic;
    const cut = moveCut(hero, kind, spellId);
    if (!cut) return generic;
    const id = kind === 'heavy' ? 'heavy' : kind === 'skill' ? 'skill' : kind === 'burst' ? 'burst' : kind === 'spell' ? `spell:${spellId ?? ''}` : `attack${kind}`;
    return this.heroCut(id, cut) ?? this.heroCut('attack0', hero.attack[0]) ?? 'attack';
  }

  /** Maps a pose to a model clip. One-shot clips (attacks, hits) restart only when a new swing begins. */
  private driveModel(pose: RigPose, dt: number): void {
    const m = this.model!;
    const v = pose.speed;
    if (!m.hasClips) { this.driveStaticModel(m, pose, dt); return; }
    const hero = this.hero;
    this.easy = false;
    // The cyclone is spun by hand over the walk; from the air Wren shoots off her bow and Sir Aldric swings one-armed,
    // so the body keeps its flying pose.
    const cyclone = pose.burst?.kind === 'cyclone';
    const airStrike = pose.mode === 'fly' && pose.attack !== undefined && (m.id === 'archer' || m.id === 'knight');
    if (m.id === 'knight') {
      // The attack cut's right arm over the glide, scrubbed by the swing's progress.
      const swing = airStrike ? m.layer(this.moveKey(pose.attackKind, pose.spellId), RIGHT_ARM) : null;
      if (this.airSwing && this.airSwing !== swing) { this.airSwing.stop(); this.airSwing = null; }
      if (swing) {
        if (!this.airSwing) { swing.reset(); swing.play(); this.airSwing = swing; }
        swing.time = swing.getClip().duration * Math.min(0.98, pose.attack!);
        swing.paused = true;
        swing.setEffectiveWeight(SIP.weight * this.flight);
      }
    }
    const hurtFor = hero ? cutSeconds(m.id, hero.hit) : 0;
    const dodgeFor = hero ? cutSeconds(m.id, hero.dodge) : 0;
    // The full-body reactions are standing clips: on foot, and through a jump or a knockback's arc (the controller is
    // in 'air' while flung), they take the body over; in flight, the water or on a wall the fly, swim and climb clips
    // keep going and a hit of any size shows as the flinch layer alone (a hero who falls there keeps his pose until
    // the switch).
    const onFoot = pose.mode === 'ground' || pose.mode === 'air';
    const bigHurt = onFoot && !!hero && !!pose.hurt?.big && pose.hurt.t < hurtFor;
    const dodging = onFoot && !!hero && !!pose.dodge && pose.dodge.t < dodgeFor;
    const dying = onFoot && !!hero && !!pose.dead;
    const freshHurt = !!pose.hurt && (this.lastHurt < 0 || pose.hurt.t < this.lastHurt);
    const freshDodge = !!pose.dodge && (this.lastDodge < 0 || pose.dodge.t < this.lastDodge);
    let walked = false;
    if (hero && dying) {
      // Down: the death clip once, held on its last frame.
      const key = this.heroCut('death', hero.death);
      if (key) { if (m.playing !== key) m.play(key, { once: true, fade: hero.death.fade ?? 0.15, speed: hero.death.speed ?? 1 }); }
      else if (m.playing !== 'death' && !m.play('death', true)) m.play('idle');
    } else if (hero && dodging) {
      const key = this.heroCut('dodge', hero.dodge);
      if (key && (freshDodge || m.playing !== key)) m.play(key, { once: true, fitTo: dodgeFor, fade: hero.dodge.fade ?? 0.06, restart: true, at: pose.dodge!.t / dodgeFor });
    } else if (hero && bigHurt) {
      const key = this.heroCut('hit', hero.hit);
      if (key && (freshHurt || m.playing !== key)) m.play(key, { once: true, fitTo: hurtFor, fade: hero.hit.fade ?? 0.06, restart: true, at: pose.hurt!.t / hurtFor });
    } else if (pose.attack !== undefined && !cyclone && !airStrike) {
      const k = pose.attackKind;
      const key = this.moveKey(k, pose.spellId);
      const cut = hero ? moveCut(hero, k, pose.spellId) : null;
      this.shotClip = k === 'heavy' ? 'heavy' : k === 'skill' || k === 'burst' || k === 'spell' ? 'cast' : 'attack';
      // A new swing starts when the progress counter restarts or the attack kind changes.
      const fresh = this.lastAttack === undefined || pose.attack < this.lastAttack || this.lastKind !== k;
      // The game seconds the move lasts: the caller's, else the cut's own; a body with neither (a companion's swing,
      // the Stream's witches casting) plays its clip at 1× from the start, as it always did.
      const fit = pose.attackDuration ?? (cut ? cutSeconds(m.id, cut) : undefined);
      const duration = fit ?? 0.6;
      if (pose.charging) {
        // Hold the heavy at its wind-up while the charge builds: the charge clip when there is one (Wren aims), else
        // the heavy cut itself, frozen at heavyHold.
        if (hero?.aimWalk && v > 0.3 && m.play(hero.aimWalk, false, Math.max(0.5, Math.min(1.5, v / Math.max(0.5, m.strideSpeed(hero.aimWalk)))))) {
          // Walking with the bow drawn (Wren): the aimed walk, its steps at the pace she moves.
        } else if (hero) {
          const held = hero.charge ?? hero.heavy;
          const holdKey = hero.charge ? this.heroCut('charge', hero.charge) ?? key : key;
          if (fresh || m.playing !== holdKey) { if (!m.play(holdKey, { once: true, fade: held.fade ?? 0.12, speed: held.speed ?? 1 })) m.play('attack', true, 0.9); }
          m.holdAt(hero.heavyHold);
        } else {
          if (fresh || m.playing !== key) { if (!m.play(key, true, 0.9)) m.play('attack', true, 0.9); }
          m.holdAt(0.3);
        }
        this.wasCharging = true;
      } else if (fresh || m.playing !== key || this.wasCharging) {
        // Released: the held wind-up plays on so that its blow lands when the game's does (a tap let go before the hold
        // frame catches up instead of trailing the damage), then at the cut's own pace; a swing started fresh is
        // fitted to its game duration and picks up at the progress the game is already at.
        if (this.wasCharging && m.playing === key) {
          const strike = m.strikeOf(key);
          m.resumeStrike(strike, (strike - pose.attack) * duration, cut?.speed ?? 1);
        } else if (!m.play(key, { once: true, fitTo: fit, fade: cut?.fade ?? (hero ? 0.08 : 0.18), restart: true, at: fit ? pose.attack : undefined })) m.play('attack', true, 1, fit);
        this.wasCharging = false;
      }
      this.lastKind = k;
    } else if (pose.pose) {
      // A clip named after the pose wins (Meshy exports 'sit', 'read', 'stir'...); then the generic fallbacks.
      const generic = pose.pose === 'sit' || pose.pose === 'drink' || pose.pose === 'read' || pose.pose === 'throne' || pose.pose === 'sitSword' || pose.pose === 'fish' || pose.pose === 'row' ? 'sit' : pose.pose === 'kneel' ? 'kneel' : 'idle';
      if (!m.play(pose.pose) && !m.play(generic)) m.play('idle');
    } else if (pose.mode === 'air') {
      const up = hero && this.takeoff ? this.heroCut('jumpUp', this.takeoff) : null;
      if (up) {
        // The crouch and the spring at 1×, then the tuck held at the apex until the ground comes back.
        if (m.playing !== up) m.play(up, { once: true, fade: 0.1 });
        m.holdAt(Math.min(0.995, hero!.jump.apex));
      } else {
        // Take off quickly, then freeze at the apex pose until the ground comes back.
        if (m.playing !== 'jump' && !m.play('jump', true, 1.6)) m.play('idle');
        m.holdAt(0.45);
      }
    } else if (pose.mode === 'fly') {
      if (!m.play('fly')) m.play('idle', false, 0.6);
      // Riding the bow wants still arms: Wren's idle gestures freely, so it is held on a calm frame.
      if (m.id === 'archer' && m.playing === 'idle') m.freezeAt(this.seat.frame);
    }
    else if (pose.mode === 'climb') {
      // The wall climb (a Meshy preset on the heroes' shared skeleton), hand over hand at the pace of the climb; still on
      // the wall it holds the grip, climbing down it plays backwards.
      const rate = pose.climbRate ?? 0;
      const speed = Math.abs(rate) < 0.1 ? 0 : Math.max(-1.6, Math.min(1.6, rate / 1.2));
      if (!m.play('climb', false, speed)) m.play('idle', false, 0.5);
    }
    else if (pose.mode === 'swim') {
      // Strokes matched to the speed through the water; treading water when still.
      if (v > 0.3) { if (!m.play('swim', false, Math.max(0.7, v / 2.6))) m.play('walk', false, 0.6); }
      else if (!m.play('swimIdle')) m.play('idle');
    }
    else walked = true;
    if (walked) this.ground(pose, v);
    else this.gait = ''; // (whatever else the body did, the next step fades in at the idle's 0.12 s, not the gait's 0.25 s)
    // A small hit, or a big one where the full reaction cannot play (in flight, the water, on a wall): the reaction's
    // flinch over the upper body, on top of whatever he is doing, eased in and out.
    if (hero && freshHurt && !(pose.hurt!.big && onFoot)) {
      const h = hero.hit;
      const from = h.from ?? 0;
      const key = this.heroCut('flinch', { key: h.key, from, to: Math.min(h.to ?? from + FLINCH.flinch, from + FLINCH.flinch) });
      const a = key ? m.layerOnce(key, hero.hitLayer, 0, FLINCH.seconds) : null;
      if (this.flinch) this.flinch.action.stop();
      this.flinch = a ? { action: a, t: 0 } : null;
    }
    if (this.flinch) {
      const f = this.flinch;
      f.t += dt;
      if (f.t >= FLINCH.seconds) { f.action.stop(); this.flinch = null; }
      else f.action.setEffectiveWeight(SIP.weight * Math.sin((f.t / FLINCH.seconds) * Math.PI));
    }
    // Wren turns side-on for a shot (her whole body on foot; in the air flyPose twists only her spine).
    if (m.id === 'archer') {
      const want = pose.attack !== undefined && !airStrike ? SHOT_TURN[this.shotClip] ?? 0 : 0;
      this.shotTurn += (want - this.shotTurn) * Math.min(1, dt * 12);
      m.root.rotation.y = this.shotTurn * (1 - this.flight);
      this.standEasy(m, dt);
    }
    m.update(dt);
    this.smoke?.update(dt, v > 0.3);
    this.lastAttack = pose.attack;
    this.lastHurt = pose.hurt?.t ?? -1;
    this.lastDodge = pose.dodge?.t ?? -1;
    if (pose.attack === undefined) { this.lastKind = undefined; this.wasCharging = false; }
  }

  /** Wren's hips and legs eased onto their upright pose while he stands still, and off it the moment he does anything else. */
  private standEasy(m: ModelRig, dt: number): void {
    const to = this.easy ? 1 : 0;
    const step = STAND.rate * dt;
    this.stood = to > this.stood ? Math.min(to, this.stood + step) : Math.max(to, this.stood - step);
    if (this.stood <= 0 && !this.stand) return;
    this.stand ??= m.still(STAND.clip, STAND.bones, STAND.at);
    if (!this.stand) return;
    if (this.stood <= 0) { this.stand.stop(); return; }
    if (!this.stand.isRunning()) this.stand.play();
    this.stand.setEffectiveWeight(layerWeight(this.stood, STAND.weight));
  }

  /** On the ground and doing nothing else: the landing crouch just after a jump, else the gait. */
  private ground(pose: RigPose, v: number): void {
    const m = this.model!;
    const hero = this.hero;
    if (hero && pose.landed !== undefined && pose.mode === 'ground') {
      // The impact crouch (shorter when he lands running), then the gait fades in over it.
      const land = hero.jump.land;
      const landFor = cutSeconds(m.id, land) * (v > 0.5 ? 0.5 : 1);
      const key = pose.landed < landFor ? this.heroCut('jumpLand', land) : null;
      if (key) {
        if (m.playing !== key) m.play(key, { once: true, fade: land.fade ?? 0.08, speed: land.speed ?? 1, at: pose.landed / Math.max(0.05, cutSeconds(m.id, land)) });
        this.gait = '';
        return;
      }
    }
    if (v <= 0.3) {
      m.play('idle', { fade: 0.12 });
      // Wren's idle clip stretches her arms up and out; she stands easy on its calm first frame (animateSnack adds
      // the breathing and the mushrooms).
      if (m.id === 'archer') { m.freezeAt(SHROOM.frame); this.easy = true; }
      this.gait = '';
      return;
    }
    const walk = hero ? m.strideSpeed(hero.walk) : 0;
    const run = hero ? m.strideSpeed(hero.run) : 0;
    if (!hero || (walk <= 0 && run <= 0)) {
      // (A little hysteresis: a speed hovering at the threshold does not flip between the run and the walk.)
      if (v > (m.playing === 'run' ? 5.1 : 5.9)) { if (!m.play('run', false, v / 7)) m.play('walk', false, v / 4); }
      else if (!m.play('walk', false, Math.max(0.6, v / 4))) m.play('run', false, v / 7);
      return;
    }
    // The gait whose natural pace is nearest the real one (switched only 0.2 m/s past the crossover, either way),
    // played at the rate that keeps the feet planted, within 0.6–1.6×: no skating along at 2.6× any more.
    const cross = walk > 0 && run > 0 ? Math.sqrt(walk * run) : walk > 0 ? Infinity : 0;
    let gait = this.gait;
    if (gait !== 'walk' && gait !== 'run') gait = v > cross ? 'run' : 'walk';
    else if (gait === 'walk' && v > cross + 0.2) gait = 'run';
    else if (gait === 'run' && v < cross - 0.2) gait = 'walk';
    if (gait === 'run' && run <= 0) gait = 'walk';
    if (gait === 'walk' && walk <= 0) gait = 'run';
    const rate = Math.min(1.6, Math.max(0.6, v / (gait === 'run' ? run : walk)));
    m.play(gait === 'run' ? hero.run : hero.walk, { speed: rate, fade: this.gait === '' ? 0.12 : 0.25 });
    this.gait = gait;
  }

  /** World-space effects (the pipe smoke, the cup's drops, Wren's sparkles): add them to the scene next to the root. */
  get trailObject(): Object3D {
    return this.fx;
  }

  /** Wound in Big Gerald's coil: kicking, flailing, arching (squeezeTurns). */
  private squeezePose(pose: RigPose): void {
    const bn = this.bones;
    if (pose.squeezed === undefined || !bn) return;
    const q = squeezeTurns(pose.squeezed);
    this.turn(bn.lUpLeg, LATERAL, q.lLeg);
    this.turn(bn.rUpLeg, LATERAL, q.rLeg);
    this.turn(bn.lLeg, LATERAL, -Math.abs(q.lLeg) * 0.8);
    this.turn(bn.rLeg, LATERAL, -Math.abs(q.rLeg) * 0.8);
    this.turn(bn.rArm, FORWARD, q.rArm);
    this.turn(bn.lArm, FORWARD, q.lArm);
    this.turn(bn.spine, LATERAL, q.spine);
    this.turn(bn.head, UP, q.head);
  }

  /**
   * A procedural turn on top of the clip. The bone's clip pose is restored at the start of the next frame: the mixer
   * only rewrites a bone when its track value changes, so a frozen or constant track would otherwise keep (and
   * pile up) every turn.
   */
  private turn(bone: Object3D | null, axis: Vector3, angle: number): void {
    if (!bone || angle === 0) return;
    if (!this.turned.some((t) => t.bone === bone)) this.turned.push({ bone, q: bone.quaternion.clone() });
    turnBone(bone, axis, angle);
  }

  /**
   * In the water the body floats: the swim clips keep the hips wherever their author put them, so the body is lifted
   * until the hips ride just under the surface (the controller keeps the feet SWIM_FLOAT below it).
   */
  private swimPose(pose: RigPose, dt: number): void {
    const m = this.model;
    const hips = this.bones?.hips;
    if (!m || !hips) return;
    let want = 0;
    if (pose.mode === 'swim') {
      m.root.updateWorldMatrix(true, true);
      want = SWIM_HIPS - (hips.getWorldPosition(_a).y - this.root.getWorldPosition(_b).y - m.root.position.y);
    }
    this.swimLift += (want - this.swimLift) * Math.min(1, dt * 6);
    if (Math.abs(this.swimLift) > 1e-3) m.root.position.y += this.swimLift;
  }

  /** Turns `bone` (by `f` of the way) so its child points at `target`, a point in the body frame. */
  private aim(bone: Object3D | null, child: Object3D | null, target: Vector3, f: number): void {
    if (!bone || !child || !this.model) return;
    const at = this.model.frame.localToWorld(target);
    const p = bone.getWorldPosition(_a);
    const from = child.getWorldPosition(_b).sub(p).normalize();
    const to = at.sub(p).normalize();
    _q.setFromUnitVectors(from, to); // w ≥ 0
    const angle = 2 * Math.acos(Math.min(1, _q.w));
    const sin = Math.sqrt(Math.max(1e-9, 1 - _q.w * _q.w));
    _ax.set(_q.x / sin, _q.y / sin, _q.z / sin);
    this.turn(bone, _ax, angle * f);
  }

  /**
   * Seated bodies sit up: some sit clips (Yung Lune's Chair_Sit) fold the torso flat over the thighs; a torso leaning
   * further than SIT_LEAN back (or a little forward) is turned at the lower spine until the neck is over the hips.
   */
  private sitUpright(pose: RigPose): void {
    const m = this.model;
    const bn = this.bones;
    const p = pose.pose;
    if (!m || !bn?.hips || !bn.spine0 || !bn.neck || !(p === 'sit' || p === 'throne' || p === 'drink' || p === 'read' || p === 'sitSword')) return;
    m.root.updateWorldMatrix(true, true);
    const hips = m.frame.worldToLocal(bn.hips.getWorldPosition(_a));
    const neck = m.frame.worldToLocal(bn.neck.getWorldPosition(_b));
    const dy = neck.y - hips.y;
    const dz = neck.z - hips.z;
    const lean = Math.atan2(-dz, dy); // > 0: leaning back, < 0: folded forward (the frame's front is +z)
    const want = Math.max(-SIT_LEAN * 0.6, Math.min(SIT_LEAN, lean));
    if (Math.abs(want - lean) < 0.05) return;
    const len = Math.hypot(dy, dz);
    this.aim(bn.spine0, bn.neck, _t.set(neck.x, hips.y + Math.cos(want) * len, hips.z - Math.sin(want) * len), 1);
  }

  /** Advance the animation. Call once per rendered frame. */
  /**
   * The body on a slope (SlopeLean): pitch toward the ground's normal, half the roll across it, a lean into turns.
   * Only the outer root tips (yaw first: rotation order 'YXZ'); the model's own root, the bones and every procedural
   * turn stay where animate puts them, so the cup, the flight poses and an NPC's pose ride on top unchanged.
   * `gx`, `gz`: the ground's gradient under the feet, or null to ease upright (flying, swimming, climbing).
   */
  slope(gx: number | null, gz: number, yaw: number, speed: number, dt: number, scale = 1): void {
    const r = this.root;
    if (r.rotation.order !== 'YXZ') r.rotation.order = 'YXZ';
    const rate = dt > 0 && this.slopeYaw !== null ? yawDelta(this.slopeYaw, yaw) / dt : 0;
    this.slopeYaw = yaw;
    // (A hero's feet stand on their own ground (plantFeet): the body stays upright on a slope, leaning only into turns.)
    const planted = this.feetOn && this.feetPlanted && gx !== null;
    easeLean(this.lean, gx === null ? null : slopeTarget(planted ? 0 : gx, planted ? 0 : gz, yaw, rate, speed, this.leanTarget, scale), dt);
    r.rotation.x = this.lean.pitch;
    r.rotation.z = this.lean.roll;
  }


  /** Feet planted this frame (a hero on foot, alive, not rolling): set by animate, read by slope and plantFeet. */
  private feetOn = false;
  /** Last frame's feet reached their ground (FootIK.footPlan): only then does the slope lean step aside. */
  private feetPlanted = false;
  private readonly feet = { drop: 0, l: 0, r: 0 };

  /**
   * Each foot on its own ground (FootIK): the hips drop to the lower foot's ground and the other leg bends up to its
   * own, eased in and out. Call after animate, with the ground's height at (x, z) under y. Heroes on foot only.
   */
  plantFeet(groundAt: (x: number, z: number, y: number) => number, dt: number): void {
    const m = this.model, bn = this.bones;
    if (!m || !bn || !this.hero || !bn.lUpLeg || !bn.rUpLeg || !bn.lLeg || !bn.rLeg || !bn.lFoot || !bn.rFoot) { this.feetPlanted = false; return; }
    let plan = { drop: 0, raiseL: 0, raiseR: 0, planted: true };
    const rootY = this.root.getWorldPosition(_a).y;
    if (this.feetOn) {
      m.root.updateWorldMatrix(true, true);
      const l = bn.lFoot.getWorldPosition(_b), gl = groundAt(l.x, l.z, rootY + 1);
      const r = bn.rFoot.getWorldPosition(_b), gr = groundAt(r.x, r.z, rootY + 1);
      plan = footPlan(rootY, gl, gr, FEET.drop * m.height / 1.8, FEET.raise * m.height / 1.8);
    }
    this.feetPlanted = plan.planted;
    const k = 1 - Math.exp(-FEET.rate * Math.max(0, dt));
    const f = this.feet;
    f.drop += (plan.drop - f.drop) * k;
    f.l += (plan.raiseL - f.l) * k;
    f.r += (plan.raiseR - f.r) * k;
    if (Math.abs(f.drop) < 1e-3 && f.l < 1e-3 && f.r < 1e-3) return;
    m.root.position.y += f.drop;
    m.root.updateWorldMatrix(true, true);
    this.root.getWorldDirection(_fwd);
    if (f.l > 2e-3) this.bendLeg(bn.lUpLeg, bn.lLeg, bn.lFoot, f.l);
    if (f.r > 2e-3) this.bendLeg(bn.rUpLeg, bn.rLeg, bn.rFoot, f.r);
  }

  /** One leg bent so its ankle rises `by` metres; the foot keeps its turn in the world. */
  private bendLeg(upLeg: Object3D, leg: Object3D, foot: Object3D, by: number): void {
    const hip = upLeg.getWorldPosition(new Vector3()), knee = leg.getWorldPosition(new Vector3()), ankle = foot.getWorldPosition(new Vector3());
    const side = _fwd.clone().cross(ankle.clone().sub(hip).normalize());
    const { upper, lower } = legIK(hip, knee, ankle, ankle.clone().setY(ankle.y + by), side);
    const wUp = upLeg.getWorldQuaternion(new Quaternion()), wLeg = leg.getWorldQuaternion(new Quaternion()), wFoot = foot.getWorldQuaternion(new Quaternion());
    for (const b of [upLeg, leg, foot]) if (!this.turned.some((t) => t.bone === b)) this.turned.push({ bone: b, q: b.quaternion.clone() });
    const pUp = upLeg.parent!.getWorldQuaternion(new Quaternion());
    const nUp = upper.clone().multiply(wUp);
    upLeg.quaternion.copy(pUp.invert().multiply(nUp));
    const nLeg = upper.clone().multiply(lower).multiply(wLeg);
    leg.quaternion.copy(nUp.clone().invert().multiply(nLeg));
    foot.quaternion.copy(nLeg.invert().multiply(wFoot));
    upLeg.updateWorldMatrix(false, true);
  }

  private readonly lean: Lean = { pitch: 0, roll: 0 };
  private readonly leanTarget: Lean = { pitch: 0, roll: 0 };
  private slopeYaw: number | null = null;

  animate(pose: RigPose, dt: number): void {
    this.feetOn = pose.mode === 'ground' && !pose.dead && !pose.dodge && !pose.pose;
    for (const t of this.turned) t.bone.quaternion.copy(t.q);
    this.turned.length = 0;
    // (The clip's finger rotations back too: a frozen or constant track would not rewrite them, and the easing would
    // pile up frame after frame.)
    for (const f of this.fingerRest) if (f.held) { f.bone.quaternion.copy(f.clip); f.held = false; }
    if (this.model) {
      this.driveModel(pose, dt);
      this.sitUpright(pose);
      this.flyPose(pose, dt);
      this.swimPose(pose, dt);
      this.animateCyclone(pose, dt);
      this.squeezePose(pose);
      this.animateCup(pose, dt);
      this.animateSnack(pose, dt);
      this.animateHold(pose);
      if (pose.look) {
        // (`turn` undoes itself next frame. A body with no neck simply does not turn.)
        this.neck ??= findNeck(this.model.root) ?? false;
        if (this.neck) this.turn(this.neck as Bone, _lookUp, pose.look);
      }
    }
    else this.placeholder?.update(dt);
    this.animateProp(pose, dt);
  }

  /**
   * His sword arm raised, the fist out in front at head height: a mob held up by the neck in his sword hand (playtest
   * 2026-11-17; the sword is put away while he holds it: animateProp).
   */
  private animateHold(pose: RigPose): void {
    const w = pose.holding ?? 0;
    const bn = this.bones;
    if (w <= 0 || !bn) return;
    this.aim(bn.rArm, bn.rForeArm, _t.set(-0.22, 1.72, 0.38), w);
    this.aim(bn.rForeArm, this.hand, _t.set(-0.08, 2.02, 0.82), w);
  }

  /** Where his sword hand is now (world); false with no rig. */
  fistAt(out: Vector3): boolean {
    if (!this.hand) return false;
    this.hand.getWorldPosition(out);
    return true;
  }

  /** The held weapon's glow: the wielded item's colour, or none. */
  setWeaponGlow(color: number | null): void {
    this.weaponGlow = color;
    if (!this.propRig) return;
    this.propRig.root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      const mat = (m.material as MeshStandardMaterial).clone();
      mat.emissive.set(color ?? 0x000000);
      mat.emissiveIntensity = color === null ? 0 : 0.6;
      m.material = mat;
    });
  }

  /**
   * The weapon's guard and tip, world space (the ends of a blade trail; the staff's grip and its casting knob): the
   * held prop's own points (PROP_ENDS), else the hand bone and a reach along it for a weapon baked into the body, else
   * a point in front of the root. False until the body has loaded.
   */
  weaponTips(guard: Vector3, tip: Vector3): boolean {
    if (this.propRig && this.prop) {
      const [g, t] = PROP_ENDS[this.def.weapon];
      this.prop.updateWorldMatrix(true, true);
      this.propRig.root.localToWorld(guard.set(0, g, 0));
      this.propRig.root.localToWorld(tip.set(0, t, 0));
      return true;
    }
    if (!this.model) return false;
    const reach = WEAPON_REACH[this.def.weapon];
    if (this.hand) {
      this.hand.updateWorldMatrix(true, false);
      this.hand.getWorldPosition(guard);
      _ax.set(0, 1, 0).transformDirection(this.hand.matrixWorld);
      tip.copy(guard).addScaledVector(_ax, reach);
      return true;
    }
    this.root.updateWorldMatrix(true, false);
    guard.set(0.5, 1.1, 0).applyMatrix4(this.root.matrixWorld);
    tip.set(0.5 + reach, 1.2, 0).applyMatrix4(this.root.matrixWorld);
    return true;
  }
}
