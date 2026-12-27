/**
 * The Moon Throne Hall inside the island castle (LAYOUT.castle): press F at the gate (the playtest of 2026-11-12: "make
 * it so I can press F and enter the castle, think of something cool to put there"). A pillared vault (galaxy-hall.glb
 * from Dd0wR9Jh2lH, re-coloured the island's cobalt) with a river of light down its aisle to an empty marble throne;
 * over the throne the island's moon hangs captive, grinning, the lost crown turning beneath it; blue flames burn
 * between the pillars. Sit on the throne and the hall takes you for its king: the moon flares, the flames leap and the
 * party is healed (main.ts, reward 'throne').
 *
 * galaxy-hall.glb at 15 m, measured from its mesh: 27 × 27 m, its floor 0.1–0.3 m up, the vault from about 11 m; a
 * clear aisle 8 m wide down the middle; pillars in four rows either side, at x ±7.5 and ±11.5 from its middle and
 * z −11.5, −5, 4 and 10.5, each about 2.4 m through.
 */
import { CROWN, KEEPER_CROWN } from './Crown';
import { fitCrown } from '../render/CrownFit';
import { type AnimationAction, Color, Group, type Mesh, type Object3D, type MeshStandardMaterial, PointLight, Vector3 } from 'three';
import { CASTLE_HALL, LAYOUT, SINK } from '../data/world';
import { MODELS } from '../data/models';
import { darkHollow } from '../render/Floors';
import { glowSprite } from '../render/Glow';
import { patchRetint } from '../render/Materials';
import { faceMoon } from '../render/MoonFace';
import type { ModelRig } from '../models/ModelRig';
import type { Footprint } from './Colliders';
import { hallFloor, hallFloorAt, hallShell, THRONE, throneSolid } from './HallShell';
import { fire } from './Fire';
import type { Interactable, Teleport } from './Interact';
import { modelLandmark } from './ModelLandmark';
import { brood, keeperSpot, risePose, RISE, TAKE_IT, ThroneKeeper } from './ThroneKeeper';
import { BoneBend, boneIn } from '../models/BoneBend';
import type { DialogueNode } from '../game/Dialogue';
import type { RealmApi } from './Realms';
import { waterRibbon } from './Water';

/** The foot of the castle's front stairs, on the island ground before its south face (castle.glb is 31 m deep). */
export const CASTLE_GATE = { x: LAYOUT.castle.x, z: LAYOUT.castle.z + 15.2 } as const;
/**
 * The landing at the top of those stairs, before the door, where you press F (measured on the model's collider: the
 * stairs climb 6.56 m from the castle's base to a landing at z + 10, the door's face at z + 9.6).
 */
export const CASTLE_DOOR = { x: LAYOUT.castle.x, z: LAYOUT.castle.z + 10, rise: 6.56 } as const;
/** Blue flames for the island's castle (cobalt, not the Lune Quarter's purple). */
const BLUE_FIRE = { core: 0x3a7bff, inner: 0xd6e6ff, ember: 0x1a3cff };
const face = (yaw: number) => Math.PI / 2 - yaw;
const PILLAR_X = [-11.5, -7.5, 7.5, 11.5];
/** The crown model's width across its rim at its registry height (measured headless: 0.649 m at 0.4 m tall). */
const CROWN_MODEL_WIDTH = 0.649 * (MODELS['giant-crown'].height / 0.4);
/** The crown model's scale on a head (a ModelRig of 'giant-crown' is its registry height; this fits it to CROWN.width). */
export const CROWN_FIT = CROWN.width / CROWN_MODEL_WIDTH;

/** The keeper, for the game (Adventures raises him to fight; main says whose crown is whose). */
export interface CrownLink {
  keeper?: ThroneKeeper;
  /** Where he sits (his feet on the seat). */
  seat?: { x: number; y: number; z: number };
  /** Him risen, as an enemy (his crown rides on his head while he fights). */
  fighter?: { pos: { x: number; y: number; z: number }; alive: boolean; object?: Object3D; yaw?: number } | null;
  /** He has begun to rise (dust, a rattle of bones). */
  rose?: () => void;
  /** The camera trembles with him while he gets up (this frame's share of the shake). */
  shake?: (k: number) => void;
  /** F at the throne: his conversation, for the HUD (the playtest of 2026-11-22). */
  talk?: (node: DialogueNode) => void;
  /** His crown is this player's already (in the bag or worn). */
  owns?: () => boolean;
  /** His crown is on the active hero's head. */
  worn?: () => boolean;
  /** Asked for the throne and he will fight for it. */
  challenge?: () => void;
  /** His crown's model in the hall (for probes). */
  crownRoot?: Object3D;
  /** His seated body's rig (for probes). */
  keeperRig?: ModelRig | null;
}

const PILLAR_Z = [-11.5, -5, 4, 10.5];

function restyle(model: ModelRig, fn: (mat: MeshStandardMaterial) => void): void {
  model.root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const mat = (m.material as MeshStandardMaterial).clone();
    fn(mat);
    m.material = mat;
  });
}

export function buildCastleHall(api: RealmApi, teleport: Teleport, reward: (what: string, line?: string) => void, groundAt: (x: number, z: number) => number, link: CrownLink = {}): Interactable[] {
  const R = CASTLE_HALL;
  const x = R.x, z = R.z, y = R.y;
  api.realm(R.id);
  const glow = (color: number, size: number, gx: number, gy: number, gz: number, opacity = 0.5) => {
    const s = glowSprite(color, size, opacity, true);
    s.position.set(gx, gy, gz);
    api.group.add(s);
    return s;
  };
  api.group.add(darkHollow(x, y, z, 40, R.fog.color));
  // The hall (its roof would be its floor in its plain baked grid: HallShell has its inside, by the mesh).
  api.place(modelLandmark('galaxy-hall', x, z, y, { collider: 'none', onLoad: (m) => restyle(m, (mat) => { patchRetint(mat, new Color(0.42, 0.52, 1.05)); mat.roughness = Math.max(0.85, mat.roughness); mat.metalness = 0; }) }));
  const floor = y + 0.15;
  const solid: Footprint[] = hallShell(x, y, z);
  for (const px of PILLAR_X) for (const pz of PILLAR_Z) solid.push({ kind: 'cyl', x: x + px, z: z + pz, r: 1.2, top: y + 11 });

  // The hall model's own throne at the far end: a pedestal 2.1 m high with a tall back (measured by rays down its mesh).
  // It had no collider; now it is solid. The moon hangs over it.
  const DAIS = { x, z: z - 10.4 };
  solid.push({ kind: 'box', x, z: DAIS.z - 0.3, hw: 2.6, hd: 2.0, top: y + 2.1 }, { kind: 'box', x, z: DAIS.z - 0.6, hw: 3, hd: 0.5, top: y + 5.6 });

  // The marble throne stands on the floor before it, facing the door (it was sunk inside that pedestal, only its arch
  // and two armrests showing: the playtest of 2026-11-14).
  const T = { x, z: z - 6.6 };

  // The river of light down the aisle, from the door to the throne's step.
  const river: Array<[number, number, number]> = [];
  for (let k = 12; k >= -4; k -= 2) river.push([x, z + k, floor - 0.05]);
  river.push([x, T.z + 1.5, floor - 0.05]);
  api.place(waterRibbon(river, 1.1, [0x0a1a6a, 0x4a8cff, 0xe0ecff], 1.2));

  // (Its step and seat solid where the stone is, HallShell.THRONE: the step's collider was a quarter of a metre under
  // its top, so what fell on it lay half inside it.)
  const throneBase = floor + 0.3;
  api.place(modelLandmark('marble-throne', T.x, T.z, throneBase, { yaw: face(Math.PI / 2), collider: 'manual', footprints: throneSolid(T.x, throneBase, T.z) }));
  api.place({ object: new Group(), footprints: solid });

  // Over it, the island's moon held captive, grinning (moon-grin); when something funny happens it laughs (moon-laugh).
  const moon = faceMoon('moon-grin', 3.2, { glow: 0.85, crescent: 0.15, light: new Vector3(0, 0.3, 1) });
  moon.group.position.set(DAIS.x, y + 7.6, DAIS.z - 1.6);
  api.group.add(moon.group);
  const laugh = faceMoon('moon-laugh', 3.2, { glow: 0.95, crescent: 0.15, light: new Vector3(0, 0.3, 1) });
  laugh.group.position.copy(moon.group.position);
  laugh.group.visible = false;
  api.group.add(laugh.group);
  const moonLight = new PointLight(0x9fb8ff, 30, 34, 1.4);
  moonLight.position.set(DAIS.x, y + 6.5, DAIS.z + 2);
  api.group.add(moonLight);
  const halo = glow(0x8fb0ff, 9, DAIS.x, y + 7.6, DAIS.z - 1.8, 0.35);

  // Sir Bonesworth on the throne, the lost crown on his skull (ThroneKeeper: ask him three times). It hung huge over the
  // empty throne once (the playtest of 2026-11-14), then sat 0.65 m wide on a 0.32 m skull; now it fits a head (Crown.ts).
  const keeper = new ThroneKeeper();
  link.keeper = keeper;
  // (Measured headless: the seat's top is 0.97 m over the floor and its front edge 0.45 m in front of the throne's middle;
  // seated 0.25 m further back his shins and feet were inside its front, the playtest of 2026-11-18 round 4.)
  // His soles rest on the step (a finger's width in it, his hips on the seat).
  const stepTop = throneBase + THRONE.step.top;
  const seat = { x: T.x, y: stepTop - 0.05, z: T.z + 0.55 };
  /** The floor where he lands off the step, and where he stands beside the throne once his crown is worn. */
  const landY = hallFloorAt(x, y, z, seat.x, seat.z + RISE.reach);
  const asideY = hallFloorAt(x, y, z, keeperSpot(seat, 0, true).x, seat.z);
  link.seat = seat;
  let keeperRig: ModelRig | null = null;
  let keeperRoot: Group | null = null;
  let keeperBase: Vector3 | null = null;
  let keeperUp = false;
  // His eyes: two red embers in the skull, kindled as he rises and burning while he fights (the playtest of 2026-11-22).
  const eyes = [glowSprite(0xff2a1a, 0.07, 0.95), glowSprite(0xff2a1a, 0.07, 0.95)];
  const eyeGlow = new Group();
  eyeGlow.add(...eyes);
  eyeGlow.visible = false;
  api.vfx({ group: eyeGlow, update: () => {} });
  const bend = new BoneBend();
  /** The hall's "forward" for him (toward the door, +z) and the axis a bow turns about (up × forward). */
  const BOW = new Vector3(1, 0, 0);
  let wasSad = false;
  let wasRising = false;
  /** In the rise's last beat: his walk is playing (he is off his stance and coming down the step). */
  let walking = false;
  let sitAction: AnimationAction | null = null;
  let standAction: AnimationAction | null = null;
  const UP = new Vector3(0, 1, 0);
  let sigh = 0;
  let brooding: ReturnType<typeof brood> | null = null;
  api.place(modelLandmark('skeleton', seat.x, seat.z, seat.y, {
    yaw: face(Math.PI / 2), clip: 'sit', collider: 'none',
    update: (_dt, root, model) => { keeperRoot = root; keeperRig = model; link.keeperRig = model; },
  }));
  // (His own fit: a bare skull is narrower than a helmeted head. Yours, once it is won, is CROWN_FIT.)
  const CROWN_H = MODELS['giant-crown'].height * (KEEPER_CROWN.width / CROWN_MODEL_WIDTH);
  const head = new Vector3();
  let laughFor = 0;
  let crownTilt = 0;
  /** The crown on his own skull (seated or rising): fitted to the skull and bowing with it (render/CrownFit). */
  const skullSeat = (root: Object3D, spin: number, tilt: number): void => {
    const rig = keeperRig as ModelRig | null;
    if (rig && fitCrown(rig.root, root, spin, tilt, 0.5, KEEPER_CROWN.sink)) return;
    head.set(seat.x, seat.y + 1.1, seat.z);
    root.position.copy(head);
  };
  api.place(modelLandmark('giant-crown', seat.x, seat.z, seat.y + 1.5, {
    collider: 'none', scale: CROWN_H / MODELS['giant-crown'].height,
    update: (dt, root) => {
      link.crownRoot = root;
      crownTilt += dt;
      // On his skull while he sits with it; on his head while he fights for it; gone once it is yours (an item now).
      const owns = link.owns?.() ?? false;
      const f = link.fighter;
      if (keeper.skullCrown(owns)) {
        root.visible = true;
        // A touch askew on a skull, rocking a little as he breathes.
        skullSeat(root, 0.4, 0.1 + Math.sin(crownTilt * 1.3) * 0.03);
      } else if (keeper.state === 'up' && f?.alive && !owns) {
        root.visible = true;
        // On his skull as he moves (it ducks with his swing), else where a standing skull would be.
        // (Looked for until found, boneIn: his model loads a moment after he becomes an enemy, and the first, empty search
        // was kept, so the crown hung 1.68 m over his feet whatever he did: the playtest of 2026-11-22.)
        if (!f.object || !fitCrown(f.object, root, 0.4, 0.12, 0.5, KEEPER_CROWN.sink)) { root.position.set(f.pos.x, f.pos.y + 1.68, f.pos.z); root.rotation.set(0.08, 0, 0.12); }
      } else root.visible = false;
    },
  }));

  // Blue flames in braziers along the aisle, between the inner pillars, and two chandeliers of candles.
  const flames: Array<{ group: Group; update: (dt: number) => void }> = [];
  const at = hallFloor(x, y, z);
  for (const side of [-1, 1]) for (const pz of [-8.2, -0.5, 7.2]) {
    const bx = x + side * 5.2, bz = z + pz;
    // (On the rock one sees under it: set on the hand-made floor they stood in the banks to their bowls, and their
    // colliders ended a step over the rock, so a hero walked onto them: the review of 2026-12-26.)
    const on = at(bx, bz);
    api.place(modelLandmark('brazier', bx, bz, on, { footprints: [{ kind: 'cyl', x: bx, z: bz, r: 0.55, top: on + 1.2 }], collider: 'manual' }));
    const f = fire(bx, on + 1.35, bz, 0.5, 8, BLUE_FIRE);
    flames.push(f);
    api.vfx(f);
  }
  for (const cz of [-2.5, 5.5]) {
    api.place(modelLandmark('chandelier', x, z + cz, y + 6.8, { collider: 'none' }));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; glow(0xffb050, 0.7, x + Math.cos(a) * 0.75, y + 7.35, z + cz + Math.sin(a) * 0.75, 0.55); }
  }

  // The door out, at the near end.
  const exitZ = z + 12.6;
  api.place(modelLandmark('treehouse-door', x, exitZ + 0.6, floor, { yaw: face(-Math.PI / 2), collider: 'none', scale: 3 / MODELS['treehouse-door'].height }));
  glow(0x9fb4ff, 2.4, x, floor + 3.2, exitZ + 0.4, 0.3);

  // The throne's blessing: once a minute; the moon laughs at every bit of the act.
  let rest = 0;
  /** Seconds since asking him to fight: the prompt waits for him to get up (a guest's ask goes by the host). */
  let asked = 0;
  let flare = 0;
  api.vfx({ group: new Group(), update: (dt) => {
    rest = Math.max(0, rest - dt);
    asked = Math.max(0, asked - dt);
    flare = Math.max(0, flare - dt);
    laughFor = Math.max(0, laughFor - dt);
    const k = flare > 0 ? Math.sin((flare / 3) * Math.PI) : 0;
    moon.group.visible = laughFor <= 0;
    laugh.group.visible = laughFor > 0;
    const shake = laughFor > 0 ? 1 + 0.06 * Math.sin(laughFor * 40) : 1;
    moon.group.scale.setScalar(1 + 0.18 * k);
    laugh.group.scale.setScalar((1 + 0.18 * k) * shake);
    moonLight.intensity = 30 + 60 * k + (laughFor > 0 ? 25 : 0);
    halo.scale.setScalar(9 * (1 + k));
    for (const f of flames) f.group.scale.setScalar(1 + 0.8 * k);
    // The keeper: on his throne, getting up off it (the rise), or gone from it while he fights for it (Adventures'
    // enemy; then a heap of bones).
    brooding = null;
    const kr = keeperRoot as Group | null;
    const rig = keeperRig as ModelRig | null;
    const rising = keeper.state === 'rising';
    const pose = rising ? risePose(keeper.riseAt) : null;
    if (kr && rig) {
      kr.visible = keeper.state === 'seated' || rising;
      // (Moved by the difference from his seat: the landmark's own placement on it is kept.)
      if (!keeperBase) keeperBase = kr.position.clone();
      const worn = link.worn?.() ?? false;
      if (pose) {
        // The rise (the playtest of 2026-11-22: "stands up in a really cool way, as if he's really dangerous"): his
        // eyes kindle, he uncoils from his seat into his combat stance (a blend held to the beat), cracks his neck, and
        // walks down off the step (he lunged off it until 2026-12-26: "does a weird jump ... he should walk").
        // (A blend from his seated clip to his combat stance, weighted by the beat: the sit-to-stand clip sits him further
        // back than the throne's sitting pose, inside its back, and played from there he vanished into the stone.)
        if (!wasRising) { wasRising = true; walking = false; bend.release(); sitAction = rig.action; rig.play('combat_stance', { fade: 0 }); standAction = rig.action; }
        // (His stride, from the moment he sets off: the stance fades into his walk.)
        if (pose.walk > 0 && !walking) { walking = true; sitAction?.stop(); sitAction = null; rig.play('walk', { fade: 0.25 }); }
        if (!walking && sitAction && standAction && sitAction !== standAction) {
          sitAction.enabled = true;
          if (!sitAction.isRunning()) sitAction.play();
          sitAction.setEffectiveWeight(1 - pose.stand);
          standAction.setEffectiveWeight(Math.max(0.001, pose.stand));
          // (This frame's blend now, not next frame's: his crown and eyes are set on this pose.)
          rig.update(0);
        }
        // (He stands up on the step, a stride off the seat, and comes down to the floor only in the lunge, past its edge:
        // lowered to the floor where he sat he went through the stone, the playtest of 2026-12-26. No lift: he walks.)
        const y = seat.y + (stepTop - seat.y) * pose.stand + (landY - stepTop) * pose.drop + pose.lift;
        kr.position.set(keeperBase.x, keeperBase.y + y - seat.y, keeperBase.z + pose.forward);
        const head = rig.bone(/head$/i);
        if (head && pose.neck !== 0) bend.bend(head, UP, pose.neck);
        if (pose.shake > 0) link.shake?.(pose.shake * dt * 3);
        // (He moved after his crown was set on him this frame: on it goes again, or it trails his skull through the lunge.)
        if (link.crownRoot?.visible && keeper.skullCrown(link.owns?.() ?? false)) { kr.updateMatrixWorld(true); skullSeat(link.crownRoot, 0.4, 0.1); }
      } else {
        if (wasRising) { wasRising = false; walking = false; bend.release(); keeperUp = !worn; sitAction = standAction = null; }
        // (His crown on a hero's head: he gets up and stands beside the throne, cold, and the seat is theirs.)
        if (worn !== keeperUp) { keeperUp = worn; bend.release(); rig.play(worn ? 'idle' : 'sit'); }
        const at = keeperSpot(seat, asideY, worn);
        kr.position.set(keeperBase.x + at.x - seat.x, keeperBase.y + at.y - seat.y, keeperBase.z + at.z - seat.z);
        // Crownless on his throne: slumped, his skull hung, sighing (the playtest of 2026-11-22: "sad, depressed").
        const sad = !worn && keeper.sad(link.owns?.() ?? false);
        // (Out of the slump the arms are let go too: the brood bends only the spine, neck and skull. Review 2026-11-29.)
        if (wasSad && !sad) bend.release();
        wasSad = sad;
        if (sad) {
          sigh += dt;
          const breath = Math.sin(sigh * 0.7) * 0.05;
          const spine = rig.bone(/spine0?2$/i) ?? rig.bone(/spine0?1$/i);
          const neck = rig.bone(/neck$/i);
          const skull = rig.bone(/head$/i);
          if (spine) bend.bend(spine, BOW, 0.32 + breath);
          if (neck) bend.bend(neck, BOW, 0.3);
          if (skull) bend.bend(skull, BOW, 0.42 + breath);
          for (const side of [/left_?arm$/i, /right_?arm$/i]) { const arm = rig.bone(side); if (arm) bend.bend(arm, BOW, 0.35); }
        } else if (!worn && keeper.state === 'seated') {
          // Crowned: brooding under the crown, now and then lifting his skull to the door, eyes flaring (ThroneKeeper.brood).
          sigh += dt;
          brooding = brood(sigh);
          const spine = rig.bone(/spine0?2$/i) ?? rig.bone(/spine0?1$/i);
          const neck = rig.bone(/neck$/i);
          const skull = rig.bone(/head$/i);
          if (spine) bend.bend(spine, BOW, brooding.spine);
          if (neck) bend.bend(neck, BOW, brooding.neck);
          if (skull) bend.bend(skull, BOW, brooding.head);
          if (link.crownRoot?.visible && keeper.skullCrown(link.owns?.() ?? false)) { kr.updateMatrixWorld(true); skullSeat(link.crownRoot, 0.4, 0.1); }
        }
      }
    }
    // His eyes: on his skull while he rises, on the risen keeper's while he fights.
    const fe = link.fighter;
    let eyeHead: Object3D | null = null;
    let fwdYaw = Math.PI / 2;
    let glowK = 0;
    if (pose && rig) { eyeHead = rig.bone(/head$/i); glowK = pose.eyes; }
    else if (brooding && rig && keeper.state === 'seated') { eyeHead = rig.bone(/head$/i); glowK = brooding.eyes; }
    else if (keeper.state === 'up' && fe?.alive && fe.object) {
      eyeHead = boneIn(fe.object, /head$/i); glowK = 1; fwdYaw = fe.yaw ?? fwdYaw;
    }
    eyeGlow.visible = !!eyeHead && glowK > 0.02;
    if (eyeHead && eyeGlow.visible) {
      eyeHead.getWorldPosition(head);
      const fx = Math.cos(fwdYaw), fz = Math.sin(fwdYaw);
      // (Bowed over: the sockets come forward and down with the skull.)
      const a = brooding && !pose ? brooding.spine + brooding.neck + brooding.head : 0;
      const up = 0.07 * Math.cos(a) - 0.1 * Math.sin(a), fwd = 0.1 * Math.cos(a) + 0.07 * Math.sin(a);
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        eyes[i].position.set(head.x + fx * fwd - fz * side * 0.04, head.y + up, head.z + fz * fwd + fx * side * 0.04);
        eyes[i].scale.setScalar(0.07 * glowK);
      }
    }
    moon.update(dt);
    laugh.update(dt);
  } });
  api.realm(null);

  // The front stairs: treads from the ground to the door's landing under the model's own steps (one of its risers is
  // 0.66 m, more than a step, so nobody could walk up), and the door's prompt on the landing.
  const doorY = groundAt(LAYOUT.castle.x, LAYOUT.castle.z) - SINK.castle + CASTLE_DOOR.rise;
  const footY = groundAt(CASTLE_GATE.x, CASTLE_GATE.z);
  const treads: Footprint[] = [];
  const run = CASTLE_GATE.z - CASTLE_DOOR.z;
  const n = Math.max(1, Math.ceil((doorY - footY) / 0.33));
  for (let i = 1; i <= n; i++) {
    const top = footY + ((doorY - footY) * i) / n;
    const zc = CASTLE_GATE.z - (run * (i - 0.5)) / n;
    treads.push({ kind: 'box', x: CASTLE_DOOR.x, z: zc, hw: 1.6, hd: run / n / 2 + 0.02, top, bottom: top - 1.2 });
  }
  api.place({ object: new Group(), footprints: treads });
  return [
    { pos: new Vector3(CASTLE_DOOR.x, doorY, CASTLE_DOOR.z), range: 2.8, zone: null, label: () => 'Enter the castle', act: () => teleport(x, floor, exitZ - 2, -Math.PI / 2, R.name) },
    { pos: new Vector3(x, floor, exitZ - 0.4), range: 1.6, zone: R.id, label: () => 'Leave the castle', act: () => { teleport(CASTLE_DOOR.x, doorY, CASTLE_DOOR.z + run / n / 2, Math.PI / 2); } },
    {
      pos: new Vector3(T.x, floor, T.z + 1.6), range: 2.4, zone: R.id,
      label: () => {
        if (keeper.state !== 'seated' || asked > 0) return null;
        const worn = link.worn?.() ?? false;
        return worn && rest > 0 ? null : keeper.prompt(worn);
      },
      act: () => {
        const worn = link.worn?.() ?? false;
        if (!worn) {
          // A word with him (the playtest of 2026-11-22): small talk, or his crown, for which he gets up and fights.
          link.talk?.(keeper.talk(link.owns?.() ?? false, () => { reward('keeper', TAKE_IT); laughFor = 3; asked = RISE.len + 1; link.challenge?.(); }));
          return;
        }
        if (rest > 0) return;
        const r = keeper.sit(true);
        if (!r.ok) return;
        rest = 60; flare = 3; laughFor = 4;
        reward('throne', r.line);
      },
    },
  ];
}
