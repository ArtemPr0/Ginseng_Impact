/**
 * Everyone else in the session, as this machine draws them: their hero (a Rig of their own, driven from their 20 Hz
 * poses, interpolated a little in the past), a coloured ring under their feet, their spells replayed (a SpellCast
 * of their own that strikes nothing), and a stand-in controller whose position the host's mobs aim at.
 */
import { AdditiveBlending, CylinderGeometry, DoubleSide, Mesh, MeshBasicMaterial, RingGeometry, Vector3, type Object3D, type Scene } from 'three';
import { ROSTER } from '../characters/roster';
import { Rig, type RigPose } from '../characters/Rig';
import { yawToRotation } from '../models/ModelRig';
import { createControllerState, type ControllerState } from '../player/CharacterController';
import type { SpellCast } from '../combat/SpellCast';
import type { Element } from '../combat/Elements';
import type { Enemy } from '../combat/Enemy';
import { SnapBuffer, INTERP_DELAY } from './Interp';
import { GEAR, POSE, type PoseMsg } from './Protocol';
import { FungusWalk } from '../player/MushroomRise';
import { FungusWall } from '../render/FungusWall';
import { IceSurf } from '../player/IceSurf';
import { IceRibbon } from '../render/IceRibbon';
import { CROWN } from '../world/Crown';
import { fitCrown } from '../render/CrownFit';

export interface RemoteHost {
  scene: Scene;
  adopt(zone: string | null, o: Object3D): void;
  heightAt(x: number, z: number, y?: number): number;
  replay(ctrl: ControllerState, element: () => Element): SpellCast;
  /** A sound from another player's hero (their cup), as loud as they are near. */
  slurp(gain: number): void;
  hearAt(x: number, z: number): number;
  /** The terrain under (x, z) (their fungus grows from it, as on their own screen). */
  groundAt(x: number, z: number): number;
  /** A fresh copy of what they wear (the sack, the crown), or the fungus's source model; null until loaded. */
  gearModel(kind: 'fungus' | 'sack' | 'crown'): Object3D | null;
  /** Where a friend riding along near (x, z) sits on this screen's carriage (null: not on it): drawn there, not at
   *  their pose a moment behind the carriage. */
  rideSeat?(x: number, z: number): { x: number; y: number; z: number; yaw: number } | null;
  /** Marks a friend's body as one of the living in the text world (game/TypoMarks livingMark); returns the call that takes the mark off. */
  living?(root: Object3D): () => void;
}

export class RemotePlayer {
  readonly buf = new SnapBuffer<PoseMsg>();
  readonly ctrl: ControllerState = createControllerState({ x: 0, y: -1000, z: 0 });
  private readonly rigs = new Map<number, Rig>();
  private readonly marks: Array<() => void> = [];
  private shown: Rig | null = null;
  private zone: string | null | undefined = undefined;
  readonly ring: Mesh;
  /** A tall pulsing pillar of their colour over them while they are down and a friend can help (the help sign). */
  readonly beam: Mesh;
  /** Set each frame by the session: they are down and this player can revive them. */
  help = false;
  caster: SpellCast | null = null;
  /** PvP: their body as everything here can hit (CombatSystem.addRival). */
  rival: Enemy | null = null;
  last: PoseMsg | null = null;
  /** The drawn pose this frame (for the name tag, the minimap). */
  readonly at = { x: 0, y: -1000, z: 0, yaw: 0 };
  hp = 1;
  max = 1;
  hero = 0;
  flags = 0;
  name: string;
  color: number;
  team: 0 | 1 = 0;
  leftAt = -1;
  /** When it was last drawn (a hidden tab draws nothing: `at` follows the poses then). */
  private drawnAt = -1e9;
  /** Their fungus walk, grown here from their poses (drawn only: it blocks nothing on this screen). */
  private fungus: FungusWalk | null = null;
  private wall: FungusWall | null = null;
  private ice: IceSurf | null = null;
  private ribbon: IceRibbon | null = null;
  /** Croak's sack on their back and the crown on their head, as they wear them (GEAR bits). */
  private sack: Object3D | null = null;
  private crown: Object3D | null = null;
  private gearT = 0;
  private readonly head = new Vector3();

  constructor(readonly slot: number, name: string, color: number, private readonly h: RemoteHost) {
    this.name = name;
    this.color = color;
    this.ring = new Mesh(new RingGeometry(0.55, 0.75, 40), new MeshBasicMaterial({ color, transparent: true, opacity: 0.75, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 2;
    this.beam = new Mesh(new CylinderGeometry(0.45, 0.7, 36, 16, 1, true), new MeshBasicMaterial({ color, transparent: true, opacity: 0.4, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }));
    this.beam.renderOrder = 2;
    this.beam.visible = false;
  }

  get alive(): boolean { return this.last !== null && !(this.flags & (POSE.DEAD | POSE.DOWN)) && !(this.flags & POSE.SPECTATE); }
  get down(): boolean { return (this.flags & POSE.DOWN) !== 0; }
  get zoneId(): string { return this.last?.zone ?? 'island'; }

  setColor(c: number): void {
    this.color = c;
    (this.ring.material as MeshBasicMaterial).color.setHex(c);
  }

  push(p: PoseMsg): void {
    this.buf.push(p.ts, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, data: p });
    this.last = p;
    this.hp = p.hp;
    this.max = Math.max(1, p.max);
    this.flags = p.fl;
    this.ctrl.pos = { x: p.x, y: p.y, z: p.z };
    this.ctrl.yaw = p.yaw;
    this.ctrl.vel = { x: p.vx, y: p.vy, z: p.vz };
    this.ctrl.mode = p.mode;
    if (performance.now() - this.drawnAt > 250) { this.at.x = p.x; this.at.y = p.y; this.at.z = p.z; this.at.yaw = p.yaw; }
  }

  private rigFor(hero: number): Rig {
    let r = this.rigs.get(hero);
    if (!r) {
      r = new Rig(ROSTER[hero] ?? ROSTER[0]);
      // Their cup is theirs: heard as near as they are, and never a feat of yours.
      r.sound = { slurp: (g) => this.h.slurp(g * this.h.hearAt(this.at.x, this.at.z)) };
      r.root.visible = false;
      const off = this.h.living?.(r.root);
      if (off) this.marks.push(off);
      this.rigs.set(hero, r);
    }
    return r;
  }

  /** Draws them at host time `now` (ms). */
  render(now: number, dt: number): void {
    // (Their spells run on even while their poses lag: what a funnel holds must come down when it ends.)
    this.caster?.update(dt);
    const s = this.buf.sample(now);
    if (!s) return;
    this.drawnAt = performance.now();
    const p = s.data;
    if (p.hero !== this.hero || !this.shown) {
      this.hero = p.hero;
      const r = this.rigFor(p.hero);
      if (this.shown && this.shown !== r) { this.shown.root.visible = false; this.shown.trailObject.visible = false; }
      this.shown = r;
      this.zone = undefined;
    }
    const rig = this.shown;
    const zone = p.zone === 'island' ? null : p.zone;
    if (zone !== this.zone) {
      this.zone = zone;
      this.h.adopt(zone, rig.root);
      this.h.adopt(zone, rig.trailObject);
      this.h.adopt(zone, this.ring);
      this.h.adopt(zone, this.beam);
    }
    const spectating = (p.fl & POSE.SPECTATE) !== 0;
    rig.root.visible = !spectating;
    rig.trailObject.visible = !spectating;
    this.ring.visible = !spectating && !(p.fl & POSE.DEAD);
    this.at.x = s.x; this.at.y = s.y; this.at.z = s.z; this.at.yaw = s.yaw;
    // Riding along on the carriage: on its seat as this screen has it (their pose trails it by the net's delay).
    const seat = (p.gr ?? 0) & GEAR.RIDE ? this.h.rideSeat?.(s.x, s.z) ?? null : null;
    if (seat) { this.at.x = seat.x; this.at.y = seat.y; this.at.z = seat.z; this.at.yaw = seat.yaw; }
    // Held in this player's fist or mind (PvP): where the grip has them, not their pose a moment behind it.
    const gripped = !!this.rival?.held;
    if (gripped) { this.at.x = this.rival!.pos.x; this.at.y = this.rival!.pos.y; this.at.z = this.rival!.pos.z; }
    rig.root.position.set(this.at.x, this.at.y, this.at.z);
    rig.root.rotation.y = yawToRotation(this.at.yaw);
    const ground = this.h.heightAt(s.x, s.z, s.y + 0.5);
    this.ring.position.set(s.x, Math.max(ground, s.y - 0.3) + 0.06, s.z);
    (this.ring.material as MeshBasicMaterial).opacity = p.fl & POSE.SHIELD ? 0.35 + 0.35 * Math.sin(now / 60) : 0.75;
    this.beam.visible = this.help && !spectating;
    if (this.beam.visible) {
      this.beam.position.set(s.x, Math.max(ground, s.y - 0.3) + 18, s.z);
      (this.beam.material as MeshBasicMaterial).opacity = 0.28 + 0.22 * Math.sin(now / 160);
    }
    // Ages in the pose were taken at its send time: add what has passed since, as drawn.
    const age = Math.max(0, (now - INTERP_DELAY - p.ts) / 1000);
    const speed = Math.hypot(p.vx, p.vz);
    const pose: RigPose = {
      mode: p.mode, speed,
      attack: p.atk !== undefined ? Math.min(1, p.atk + (p.ad ? age / p.ad : 0)) : undefined,
      attackKind: p.ak, spellId: p.sp, attackDuration: p.ad, charging: !!p.ch,
      landed: (p.ld ?? 5) + age,
      burst: p.bu ? { kind: p.bu[0] as never, t: p.bu[1] + age } : undefined,
      climbRate: p.cr ?? 0,
      hurt: p.hu ? { t: p.hu[0] + age, big: p.hu[1] === 1 } : undefined,
      dodge: p.dg !== undefined ? { t: p.dg + age } : undefined,
      dead: (p.fl & (POSE.DEAD | POSE.DOWN)) !== 0,
      holding: p.hold ?? 0,
      flick: p.fk ? { t: p.fk[0] + age, x: p.fk[1], z: p.fk[2] } : undefined,
      pose: p.em,
    };
    if (p.lf) rig.root.position.y += p.lf;
    if (p.mode === 'ground') rig.slope(0, 0, s.yaw, speed, dt);
    else rig.slope(null, 0, s.yaw, 0, dt);
    rig.animate(pose, dt);
    if (!seat && !gripped) rig.plantFeet((x, z, y) => this.h.heightAt(x, z, y), dt);
    this.drawGear(p, s, rig, zone, spectating, dt);
    if (this.rival) {
      if (!gripped) { this.rival.pos.x = s.x; this.rival.pos.y = s.y; this.rival.pos.z = s.z; }
      this.rival.yaw = s.yaw;
      this.rival.hp = this.alive ? Math.max(1, p.hp) : 0;
      if (!this.alive && this.rival.alive) this.rival.brain.state = 'dead';
      else if (this.alive && !this.rival.alive) this.rival.brain.state = 'idle';
      // (A dead rival is no mark: lock-on and the crosshair skip what is not shown.)
      this.rival.object.visible = this.alive;
    }
  }

  /** What they have on (the playtest of 2026-11-21: a friend's mushroom walk, sack and crown were not seen). */
  private drawGear(p: PoseMsg, s: { x: number; y: number; z: number }, rig: Rig, zone: string | null, spectating: boolean, dt: number): void {
    const gr = spectating ? 0 : p.gr ?? 0;
    this.gearT += dt;
    // Their fungus: the same wall their walk grows on their screen, along the path they take here.
    const walking = (gr & GEAR.FUNGUS) !== 0;
    if (walking && !this.fungus) {
      this.fungus = new FungusWalk();
      this.wall = new FungusWall();
      this.h.scene.add(this.wall.group);
    }
    if (this.fungus && this.wall) {
      this.fungus.trace(dt, s, walking, (x, z) => this.h.groundAt(x, z));
      const src = this.h.gearModel('fungus');
      if (src) this.wall.setModel(src);
      const f = this.fungus;
      this.wall.update(f.slices, (sl) => f.scale(sl));
    }
    // Their ice surf: the ribbon laid under where they ride.
    const surfing = (gr & GEAR.SURF) !== 0;
    if (surfing && !this.ice) {
      this.ice = new IceSurf();
      this.ribbon = new IceRibbon();
      this.h.scene.add(this.ribbon.mesh);
    }
    if (this.ice && this.ribbon) {
      const ice = this.ice;
      ice.trace(dt, s, surfing);
      this.ribbon.update(ice.segs, (g) => ice.scale(g));
    }
    // Croak's sack, swaying on their back (Adventures hangs it the same way on this hero).
    const bagged = (gr & GEAR.SACK) !== 0;
    if (bagged && !this.sack) this.sack = this.h.gearModel('sack');
    if (this.sack) {
      if (this.sack.parent !== rig.root) rig.root.add(this.sack);
      this.sack.visible = bagged;
      if (bagged) {
        this.sack.position.set(0, 0.45, -0.42);
        this.sack.rotation.set(0.12 + Math.sin(this.gearT * 3.1) * 0.05, 0, Math.sin(this.gearT * 2.3) * 0.06);
      }
    }
    // The crown on their head: under the top of the head where the rig has one, on Orlan's hat cone (main's crownSeat).
    const crowned = (gr & GEAR.CROWN) !== 0;
    if (crowned && !this.crown) { this.crown = this.h.gearModel('crown'); if (this.crown) this.h.adopt(zone, this.crown); }
    if (this.crown) {
      if (this.crown.userData.zone !== zone) { this.crown.userData.zone = zone; this.h.adopt(zone, this.crown); }
      this.crown.visible = crowned;
      if (crowned) {
        if (!rig.model || !fitCrown(rig.model.root, this.crown, this.gearT * 0.3, 0.05)) {
          this.head.set(s.x, s.y + CROWN.hatRest * rig.root.scale.y, s.z);
          this.crown.position.copy(this.head);
          this.crown.rotation.set(0.03, this.gearT * 0.3, 0.04);
        }
      }
    }
  }

  /** Their spell, cast where they stood when they cast it. */
  cast(hero: string, slot: number, from: [number, number, number], yaw: number, aim: [number, number, number], kick: boolean, element: () => Element, aimV: { set(x: number, y: number, z: number): unknown }): void {
    if (!this.caster) this.caster = this.h.replay(this.ctrl, element);
    this.ctrl.pos = { x: from[0], y: from[1], z: from[2] };
    this.ctrl.yaw = yaw;
    aimV.set(aim[0], aim[1], aim[2]);
    if (kick) this.caster.kickWall(aimV as never);
    else this.caster.cast(hero, slot, aimV as never);
  }

  dispose(): void {
    // (Gone mid-spell: what their tornado or black hole held is let go, its whirls go with it, and everything their
    // caster put in the scene comes out: review C7.)
    this.caster?.dispose();
    this.caster = null;
    for (const r of this.rigs.values()) { r.root.removeFromParent(); r.trailObject.removeFromParent(); }
    for (const off of this.marks.splice(0)) off();
    this.ring.removeFromParent();
    this.beam.removeFromParent();
    this.wall?.clear();
    this.wall?.group.removeFromParent();
    this.fungus?.clear();
    this.ice?.clear();
    this.ribbon?.dispose();
    this.sack?.removeFromParent();
    this.crown?.removeFromParent();
    this.beam.geometry.dispose();
    (this.beam.material as MeshBasicMaterial).dispose();
    this.rigs.clear();
    this.shown = null;
  }
}
