/**
 * Round 10's spells (2026-12-13), from the Small Magic reels: Sir Aldric's Crimson Domain (DgbdLRHAOSs) and Gather
 * (DgUujBBOdyv); Wren's Azure Pull (DgxYfTJySSi) and Thunder Spear (DgiMwGhKfYd); Orlan's Zenith (DgW6VFjhHy_),
 * Explosion and Hollow (DgaeJYgTh5V) and the Rift (Dgnxo3hu1f4). Each is a few short tasks run every step, as in
 * ReelMoves; what they draw is render/SmallMagicFx plus the spell system's own explosions, fires and rune circles.
 */
import { Color, Vector3 } from 'three';
import type { CasterStamp, SpellHost } from './SpellCast';
import type { SpellDef } from './Spells';
import type { Enemy } from './Enemy';
import type { Explosions } from '../render/Explosion';
import type { GroundFires } from '../render/GroundFire';
import type { RuneCircles } from '../render/RuneCircle';
import type { WaterFx } from '../render/WaterFx';
import type { Piece } from '../world/Debris';
import { Lightning } from '../render/Lightning';
import { GlowOrb, RiftFx, Rocks, Slashes, beamOf, disposeGroup, domeOf, spearOf } from '../render/SmallMagicFx';

/** What the spell system lends these spells. */
export interface MagicKit {
  blast(at: Vector3, r: number, mult: number, knock: number, stop?: number, skip?: Set<Enemy>): Enemy[];
  boom(at: Vector3, color: number, r: number, shake: number): void;
  quake(at: Vector3, r: number, shake: number): void;
  runes: RuneCircles;
  explosions: Explosions;
  fires: GroundFires;
  water: WaterFx;
  /** Whom the blows land as now, and to switch it (SpellCast's caster stamps, review C3). */
  who?(): CasterStamp | null;
  as?(who: CasterStamp | null): void;
}

/** Crimson Domain: its circle (m), the orb's rise before it opens (s), how long the world stays red, a cut every `every` s, one blow per mob per `cut` s. */
export const DOMAIN = { radius: 10, open: 0.8, last: 4, every: 0.09, cut: 0.3, fade: 0.5 } as const;
/** Gather: the bead rises `up` m in `rise` s, pulls the ground up for `pull` s into a ball (`ball` m), which falls in `fall` s; its rocks lie `rest` s. */
export const GATHER = { up: 14, rise: 1.0, pull: 2.8, fall: 0.9, radius: 7, rocks: 30, ball: 1.7, rest: 8 } as const;
/** Azure Pull: the orb rolls at `speed` m/s to the crosshair, lives `life` s, takes what is within `radius`, spins it `core` m round itself, crushes every `tick` s, spits it out at `out` m/s. */
export const AZURE = { speed: 4, life: 4.5, radius: 6, core: 1.4, tick: 0.5, out: 13, height: 1.6 } as const;
/** Thunder Spear: the charge in the hand (s), the throw (m/s), the burst (m), its bolts, the rain under him for `rain` s, a bolt every `every` s. */
export const SPEAR = { charge: 0.45, speed: 42, radius: 5, bolts: 8, rain: 3.5, every: 0.16 } as const;
/** Zenith: the sun swells for `grow` s to `size` m, is hurled down in `fly` s, burns `radius` m. */
export const ZENITH = { grow: 2.2, fly: 0.55, size: 4.5, radius: 7 } as const;
/** Explosion: the stacked circles hold `lead` s before the blast, `radius` m round (its SpellDef radius). */
export const EXPLOSION = { lead: 1.6, radius: 6.5 } as const;
/** Hollow: charged in the hand for `charge` s, flies at `speed` m/s for `reach` m, boring a hole `bore` m round, every `step` m. */
export const HOLLOW = { charge: 0.6, speed: 28, reach: 40, bore: 1.7, step: 0.6 } as const;
/** Rift: leads at most `reach` m; opens `ahead` m before him in `open` s, `width` x `height` m, and stays `life` s. */
export const RIFT = { reach: 45, open: 0.35, life: 7, width: 2.4, height: 4.4, ahead: 2.5 } as const;
/**
 * Worldbreaker: the air cracks for `build` s, then a blast front runs a lane `length` x `width` m at `wave` m/s, breaking
 * it every `step` m. `slabs` plates of turf tilt up at `slabsAt` s; each step digs `dig` m round, `depth` deep; leaving
 * `leash` m of where he cast calls it off; the rubble lies `rest` s.
 */
export const WORLDBREAK = { build: 1.66, length: 26, width: 12, wave: 60, step: 3, slabsAt: 0.9, slabs: 12, dig: 4.2, depth: 1.5, leash: 1.5, rest: 8 } as const;
/**
 * Convergence: the blue orb joins the red at `blue` s, they are one at `merge`, the world goes black from `black` to
 * `fire`; then the sphere (`radius` m) runs `reach` m along the ground at `speed` m/s, breaking and digging (`dig` m
 * round, `depth` deep) every `step` m. Its scars glow `glow` s and fade over `fade`.
 */
export const CONVERGENCE = { blue: 0.25, merge: 1.25, black: 1.6, fire: 1.9, speed: 34, reach: 60, radius: 4, step: 2.5, dig: 4, depth: 1.6, glow: 6, fade: 1.5 } as const;

const IDS = new Set(['crimson-domain', 'gather', 'azure-pull', 'thunder-spear', 'zenith', 'explosion', 'hollow', 'rift']);

type Task = (dt: number) => boolean;

const UP = new Vector3(0, 1, 0);
const BOLT = 0xcfe8ff;
const _v = new Vector3();

/** How far (x, y, z) is from the segment a-b. */
function segDist(x: number, y: number, z: number, a: Vector3, b: Vector3): number {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const l2 = dx * dx + dy * dy + dz * dz || 1e-9;
  const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / l2));
  return Math.hypot(x - a.x - dx * u, y - a.y - dy * u, z - a.z - dz * u);
}

/** Throws a mob into a real flight (Enemy.thrown): not bosses, flyers, rooted things, nor one held or in the air. */
function fling(e: Enemy, vx: number, vy: number, vz: number): void {
  if (!e.alive || e.def.boss || e.def.flying || !(e.def.speed > 0) || e.held || e.thrown) return;
  e.thrown = { vx, vy, vz, spin: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 4), angle: 0 };
}

const smooth = (u: number) => u * u * (3 - 2 * u);

export class SmallMagic {
  private readonly tasks: Task[] = [];
  /** Tasks on the caster's own body (a charge in the hand, the rain under him), with what each leaves to tidy if cut short. */
  private readonly own = new Map<Task, () => void>();
  /** What is in the scene or holding mobs: tidied when its task ends, or all at once at release. */
  private readonly standing = new Set<() => void>();
  readonly lightning = new Lightning(16);
  /** Each task's caster (review C3): its blows land as them. */
  private readonly whoOf = new WeakMap<Task, CasterStamp | null>();

  constructor(private readonly h: SpellHost, private readonly k: MagicKit) {
    h.scene.add(this.lightning.group);
  }

  static has(id: string): boolean { return IDS.has(id); }

  /** Tasks still running (tests). */
  get running(): number { return this.tasks.length; }

  update(dt: number): void {
    this.lightning.update(dt);
    for (let i = this.tasks.length - 1; i >= 0; i--) {
      const t = this.tasks[i];
      // (A task can end the caster's turn, which takes tasks out while this walks them.)
      if (!t) continue;
      const who = this.whoOf.get(t) ?? null;
      this.k.as?.(who);
      const done = t(dt);
      this.stampFrom(0, who);
      if (done) { this.own.delete(t); this.tasks.splice(this.tasks.indexOf(t), 1); }
    }
    this.k.as?.(null);
  }

  /** Tasks from index `from` on that have no caster yet are `who`'s. */
  private stampFrom(from: number, who: CasterStamp | null): void {
    for (let i = Math.max(0, from); i < this.tasks.length; i++) if (!this.whoOf.has(this.tasks[i])) this.whoOf.set(this.tasks[i], who);
  }

  /** The caster is off the field (switched out, fallen): what is in their hand or on their body stops. */
  endSelf(): void {
    for (const [t, undo] of this.own) {
      const i = this.tasks.indexOf(t);
      if (i >= 0) this.tasks.splice(i, 1);
      undo();
    }
    this.own.clear();
  }

  /** Done with (its player left): everything still out is taken away, every mob held let go. */
  release(): void {
    for (const f of [...this.standing]) f();
    this.standing.clear();
    this.own.clear();
    this.tasks.length = 0;
    this.lightning.group.removeFromParent();
  }

  /** Registers `undo` to run once, at the task's end or at release; returns the call that runs it. */
  private keep(undo: () => void): () => void {
    const once = () => { if (this.standing.delete(once)) undo(); };
    this.standing.add(once);
    return once;
  }

  private ground(p: Vector3, above = 2): Vector3 { p.y = this.h.heightAt(p.x, p.z, p.y + above); return p; }

  /** The flat way from the hero to `aim` (his facing when it is on him). */
  private heading(aim: Vector3): { x: number; z: number; d: number } {
    const c = this.h.controller;
    const dx = aim.x - c.pos.x, dz = aim.z - c.pos.z, d = Math.hypot(dx, dz);
    return d > 0.5 ? { x: dx / d, z: dz / d, d } : { x: Math.cos(c.yaw), z: Math.sin(c.yaw), d: 0 };
  }

  /** A friend's cast replayed here takes hold only of mobs every screen shares (SpellCast.notMine). */
  private mine(e: Enemy): boolean { return !(this.h.moveOnly && (e.rival >= 0 || e.netId < 0)); }

  private liftable(e: Enemy): boolean {
    return e.alive && !e.def.boss && !e.def.flying && e.def.speed > 0 && !e.held && !e.thrown && !e.def.prop && this.mine(e);
  }

  /** Hits each mob within `r` of `at` not in `once` (adding it), for `mult`, thrown `knock`; returns them. */
  private hitAt(at: Vector3, r: number, mult: number, knock: number, once: Set<Enemy>): Enemy[] {
    const out: Enemy[] = [];
    for (const e of this.h.enemies.slice()) {
      if (!e.alive || once.has(e) || !this.h.reachable(e, r, at)) continue;
      once.add(e);
      this.h.hit(e, mult, knock, 0.06, new Vector3(e.pos.x, e.pos.y + 0.8, e.pos.z));
      out.push(e);
    }
    return out;
  }

  /** Drags the loose pieces within `r` of (x, z) toward `to` (3D), `pull` hard. */
  private drawIn(to: Vector3, r: number, pull: number, dt: number): void {
    for (const sim of this.h.debris()) {
      sim.push(to.x, to.z, r, (p: Piece, dx: number, dz: number, d: number) => {
        sim.wake(p);
        const inv = 1 / Math.max(0.5, d);
        p.vx += (-dz * inv * pull * 0.6 - dx * inv * pull) * dt;
        p.vz += (dx * inv * pull * 0.6 - dz * inv * pull) * dt;
        p.vy += (9.81 + (to.y - p.y) * 1.4) * dt;
        const damp = Math.exp(-1.6 * dt);
        p.vx *= damp; p.vy *= damp; p.vz *= damp;
      });
    }
  }

  /** Throws the loose pieces within `r` of `at` out every way. */
  private spitOut(at: Vector3, r: number, speed: number): void {
    for (const sim of this.h.debris()) {
      sim.push(at.x, at.z, r, (p: Piece, dx: number, dz: number, d: number) => {
        sim.wake(p);
        const inv = 1 / Math.max(0.3, d);
        p.vx = dx * inv * speed * (0.7 + Math.random() * 0.6);
        p.vz = dz * inv * speed * (0.7 + Math.random() * 0.6);
        p.vy = 4 + Math.random() * 6;
      });
    }
  }

  cast(s: SpellDef, hand: Vector3, aim: Vector3): void {
    const n = this.tasks.length;
    this.castNow(s, hand, aim);
    this.stampFrom(n, this.k.who?.() ?? null);
  }

  private castNow(s: SpellDef, hand: Vector3, aim: Vector3): void {
    switch (s.id) {
      case 'crimson-domain': return this.domain(s);
      case 'gather': return this.gather(s, aim);
      case 'azure-pull': return this.azure(s, hand, aim);
      case 'thunder-spear': return this.spear(s, hand, aim);
      case 'zenith': return this.zenith(s, aim);
      case 'explosion': return this.explosion(s, aim);
      case 'hollow': return this.hollow(s, aim);
      case 'rift': return this.rift(aim);
    }
  }

  // --- Sir Aldric ---------------------------------------------------------------------------------------------------

  /**
   * (DgbdLRHAOSs) A red orb rises over him and bursts; a red rune circle covers the ground round him, the world goes red
   * and black, and for four seconds red cuts cross the air: every mob inside is cut again and again, every wall and
   * house in the circle cut down, and at the end it shatters.
   */
  private domain(s: SpellDef): void {
    const h = this.h, c = h.controller, k = this.k, R = DOMAIN.radius;
    const at = this.ground(new Vector3(c.pos.x, c.pos.y, c.pos.z), 1);
    const orb = new GlowOrb('crimson-orb', s.color, { core: 0xffd8d8, rings: 2 });
    orb.group.position.set(at.x, at.y + 2.4, at.z);
    orb.group.scale.setScalar(0.15);
    const dome = domeOf('crimson-dome', 0x1c0003, true);
    dome.position.copy(at);
    dome.scale.setScalar(R + 1.5);
    dome.visible = false;
    // (Paler than the red world and wide enough to read from across the circle.)
    const cuts = new Slashes('crimson-cuts', 0xff6a6a, 40, 0.2);
    h.scene.add(orb.group, dome, cuts.mesh);
    k.runes.cast(at, s.color, { radius: R, hold: DOMAIN.open + DOMAIN.last });
    const done = this.keep(() => { orb.dispose(); dome.removeFromParent(); dome.material.dispose(); cuts.dispose(); });
    const last = new Map<Enemy, number>();
    const end = DOMAIN.open + DOMAIN.last;
    let t = 0, next = DOMAIN.open, n = 0, opened = false, shattered = false;
    h.audio.spell('charge');
    this.tasks.push((dt) => {
      t += dt;
      orb.update(dt);
      cuts.update(dt);
      if (t < DOMAIN.open) {
        orb.group.scale.setScalar(0.15 + 0.5 * (t / DOMAIN.open));
        orb.group.position.y = at.y + 2.4 + t * 0.8;
        return false;
      }
      if (!opened) {
        opened = true;
        orb.dispose();
        dome.visible = true;
        h.grade?.('crimson', DOMAIN.last);
        h.pulse?.(0.8);
        k.boom(_v.set(at.x, at.y + 2.4, at.z), s.color, 2.5, 0.6);
        h.audio.spell('moon');
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          h.smoke?.(_v.set(at.x + Math.cos(a) * R, at.y + 1, at.z + Math.sin(a) * R), 2.5, 0x5a0008, 4.5);
        }
      }
      dome.material.opacity = t < end ? Math.min(0.6, (t - DOMAIN.open) * 2.5) : Math.max(0, 0.6 * (1 - (t - end) / DOMAIN.fade));
      while (t >= next && next < end) { next += DOMAIN.every; this.slash(s, at, last, t, cuts, n++); }
      if (t >= end && !shattered) {
        // It shatters: what stood in the circle breaks into red shards.
        shattered = true;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.3;
          h.smash(at.x + Math.cos(a) * R * 0.5, at.y + 1.2, at.z + Math.sin(a) * R * 0.5, 2.4, 'skill');
        }
        h.smash(at.x, at.y + 1.2, at.z, 2.4, 'skill');
        h.fx.sparks(_v.set(at.x, at.y + 1.5, at.z), UP, 40, s.color, 9, 1);
        h.shake(0.7);
        h.audio.spell('rumble');
      }
      if (t < end + DOMAIN.fade) return false;
      done();
      return true;
    });
  }

  /** One of the domain's cuts: through a mob inside (three in five), else across the air somewhere in the circle. */
  private slash(s: SpellDef, at: Vector3, last: Map<Enemy, number>, t: number, cuts: Slashes, n: number): void {
    const h = this.h, R = DOMAIN.radius;
    // (Never through a wall: what is out of reach of the circle's heart is not inside it.)
    const inside = h.enemies.filter((e) => e.alive && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= R && Math.abs(e.pos.y - at.y) < 8 && h.reachable(e, R, at));
    const p = new Vector3();
    if (inside.length && n % 5 < 3) {
      const e = inside[Math.floor(Math.random() * inside.length)];
      p.set(e.pos.x, e.pos.y + 0.9, e.pos.z);
    } else {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R * 0.9;
      p.set(at.x + Math.cos(a) * r, 0, at.z + Math.sin(a) * r);
      p.y = h.heightAt(p.x, p.z, at.y + 4) + 0.5 + Math.random() * 2.5;
    }
    const yaw = Math.random() * Math.PI * 2, pitch = (Math.random() - 0.5) * 1.2, len = 5 + Math.random() * 6;
    const d = new Vector3(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
    const a = p.clone().addScaledVector(d, -len / 2), b = p.clone().addScaledVector(d, len / 2);
    cuts.cut(a, b, 0.45);
    for (const e of inside) {
      if (t - (last.get(e) ?? -9) < DOMAIN.cut) continue;
      if (segDist(e.pos.x, e.pos.y + 0.9, e.pos.z, a, b) > 1.1 + (e.def.bodyRadius ?? 0.4)) continue;
      last.set(e, t);
      const hitAt = new Vector3(e.pos.x, e.pos.y + 0.9, e.pos.z);
      h.hit(e, s.mult, 1.2, 0.03, hitAt);
      h.fx.sparks(hitAt, d, 8, s.color, 6, 0.5);
    }
    // What stands in its way is cut (every other cut: a house takes several).
    if (n % 2 === 0) {
      for (const f of [0.3, 0.7]) {
        const q = new Vector3().lerpVectors(a, b, f);
        if (Math.hypot(q.x - at.x, q.z - at.z) <= R) h.smash(q.x, q.y, q.z, 1.1, 'skill');
      }
    }
    if (n % 3 === 0) h.audio.spell('whoosh');
  }

  /**
   * (DgUujBBOdyv) A black bead rises over the crosshair in a sunburst; a white beam joins it to the ground, and rocks,
   * turf, the house and the mobs there are pulled up the beam and packed round it into a ball of rock. Then it falls,
   * catches fire, and bursts: a field of boulders and fires.
   */
  private gather(s: SpellDef, aim: Vector3): void {
    const h = this.h, k = this.k, R = GATHER.radius;
    const at = this.ground(aim.clone());
    const top = new Vector3(at.x, at.y + GATHER.up, at.z);
    const bead = new GlowOrb('gather-bead', 0xfff0d8, { core: 0x050505, rings: 0, shell: 0.14, halo: 0.24 });
    bead.group.scale.setScalar(0.55);
    bead.group.position.set(at.x, at.y + 1, at.z);
    const beam = beamOf('gather-beam', 0xfff4e0);
    beam.visible = false;
    const rocks = new Rocks('gather-rocks', GATHER.rocks);
    h.scene.add(bead.group, beam, rocks.mesh);
    const light = h.lights?.hold(0xfff0d8, 0, 30);
    interface Rock { from: Vector3; dir: Vector3; u: number; size: number; spin: Vector3; p: Vector3; v?: Vector3; rest?: boolean }
    const stones: Rock[] = [];
    const lifted = new Map<Enemy, { from: Vector3; dir: Vector3; u: number }>();
    const done = this.keep(() => {
      bead.dispose(); disposeGroup(beam); rocks.dispose();
      for (const e of lifted.keys()) e.held = false;
      lifted.clear();
      if (light) light.done = true;
    });
    const T1 = GATHER.rise, T2 = T1 + GATHER.pull, T3 = T2 + GATHER.fall;
    const ball = top.clone();
    let t = 0, tearAt = T1, trail = 0, landed = false, turn = 0;
    h.audio.spell('charge');
    const onBall = (dir: Vector3, r: number, out: Vector3) =>
      out.set(ball.x + (dir.x * Math.cos(turn) - dir.z * Math.sin(turn)) * r, ball.y + dir.y * r, ball.z + (dir.x * Math.sin(turn) + dir.z * Math.cos(turn)) * r);
    this.tasks.push((dt) => {
      t += dt;
      turn += dt * 0.9;
      bead.update(dt);
      if (t < T1) {
        bead.group.position.y = at.y + 1 + (GATHER.up - 1) * smooth(t / T1);
        ball.copy(bead.group.position);
      } else if (t < T2) {
        ball.copy(top);
        bead.group.position.copy(top);
        beam.visible = true;
        beam.scale.set(0.28 + 0.07 * Math.sin(t * 40), GATHER.up, 0.28 + 0.07 * Math.sin(t * 40));
        beam.position.set(at.x, at.y + GATHER.up / 2, at.z);
        if (light) { light.pos.copy(top); light.intensity = 16; }
        const u = (t - T1) / GATHER.pull;
        // The ground comes up the beam, a rock at a time, each leaving a pit where it was.
        while (stones.length < Math.min(GATHER.rocks, Math.ceil(GATHER.rocks * u * 1.25))) {
          const a = Math.random() * Math.PI * 2, r = 1 + Math.sqrt(Math.random()) * R;
          const from = this.ground(new Vector3(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r), 3);
          const dir = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
          stones.push({ from, dir, u: 0, size: 0.6 + Math.random() * 0.7, spin: new Vector3(Math.random(), Math.random(), Math.random()), p: from.clone() });
          h.dig(from.x, from.z, 0.6, 0.12);
          h.fx.dust(from, 0.6);
        }
        if (t >= tearAt) { tearAt += 0.4; h.tear?.(at.x, at.z, R, 5); }
        for (const e of h.enemies) {
          if (lifted.has(e) || !this.liftable(e) || !h.reachable(e, R, at)) continue;
          e.held = true;
          lifted.set(e, { from: new Vector3(e.pos.x, e.pos.y, e.pos.z), dir: new Vector3(Math.random() - 0.5, -0.2 - Math.random() * 0.6, Math.random() - 0.5).normalize(), u: 0 });
        }
        this.drawIn(top, R + 2, 10, dt);
      } else if (t < T3) {
        // It falls and catches fire.
        beam.visible = false;
        const u = Math.min(1, (t - T2) / GATHER.fall);
        ball.set(at.x, top.y + (at.y + GATHER.ball - top.y) * u * u, at.z);
        bead.group.position.copy(ball);
        rocks.burn(u);
        if (light) { light.pos.copy(ball); light.intensity = 10 + 20 * u; }
        if ((trail -= dt) <= 0) {
          trail = 0.08;
          h.fx.sparks(ball, UP, 14, 0xff7a20, 5, 1);
          k.explosions.burst(_v.set(ball.x, ball.y + 1.5, ball.z), 1.4, { hot: 0xff8a30, smoke: 0.6, density: 8 });
        }
      } else if (!landed) {
        landed = true;
        bead.dispose();
        if (light) light.done = true;
        for (const e of lifted.keys()) { e.held = false; e.pos.y = h.heightAt(e.pos.x, e.pos.z, e.pos.y + 1); }
        const struck = k.blast(at, R, s.mult, 9, 0.12);
        for (const e of struck) {
          const dx = e.pos.x - at.x, dz = e.pos.z - at.z, d = Math.hypot(dx, dz) || 1;
          fling(e, (dx / d) * 7, 9, (dz / d) * 7);
        }
        lifted.clear();
        k.boom(at, 0xff7a20, R * 0.6, 1);
        k.quake(at, R * 0.8, 1);
        k.explosions.burst(_v.set(at.x, at.y + 1, at.z), R * 0.85, { hot: 0xff8a30, smoke: 1.4 });
        k.fires.ignite(at, R, 16, (x, z) => h.heightAt(x, z, at.y + 2));
        h.dig(at.x, at.z, R * 0.55, 0.6, 'burnt');
        h.smash(at.x, at.y + 1, at.z, R * 0.5, 'skill');
        h.pulse?.(0.7);
        h.audio.spell('rumble');
        // The ball breaks into a field of boulders.
        for (const r of stones) {
          const dx = r.p.x - at.x, dz = r.p.z - at.z, d = Math.hypot(dx, dz) || 1, sp = 5 + Math.random() * 7;
          r.v = new Vector3((dx / d) * sp, 5 + Math.random() * 4, (dz / d) * sp);
          r.u = 1;
        }
      }
      // The rocks: up the beam onto the ball, round with it, then thrown out and lying where they land.
      for (let i = 0; i < stones.length; i++) {
        const r = stones[i];
        if (r.v) {
          if (!r.rest) {
            r.v.y -= 9.81 * dt;
            r.p.addScaledVector(r.v, dt);
            const g = h.heightAt(r.p.x, r.p.z, r.p.y + 1);
            if (r.p.y <= g + r.size * 0.3) { r.p.y = g + r.size * 0.3; r.rest = true; }
            r.spin.multiplyScalar(1 + dt);
          }
        } else if (r.u < 1) {
          r.u = Math.min(1, r.u + dt / 0.8);
          const e = smooth(r.u);
          onBall(r.dir, GATHER.ball, _v);
          r.p.lerpVectors(r.from, _v, e);
          r.p.y += Math.sin(e * Math.PI) * 2;
        } else onBall(r.dir, GATHER.ball, r.p);
        const shrink = landed ? Math.max(0, Math.min(1, (T3 + GATHER.rest - t) / 1)) : Math.min(1, r.u * 3);
        rocks.place(i, r.p, r.spin, r.size * shrink);
      }
      if (landed) rocks.burn(Math.max(0, 1 - (t - T3) / 3));
      for (const [e, m] of lifted) {
        if (!e.alive) { e.held = false; lifted.delete(e); continue; }
        m.u = Math.min(1, m.u + dt / 1.1);
        onBall(m.dir, GATHER.ball + 0.6, _v);
        const q = smooth(m.u);
        e.pos.x = m.from.x + (_v.x - m.from.x) * q;
        e.pos.y = m.from.y + (_v.y - m.from.y) * q;
        e.pos.z = m.from.z + (_v.z - m.from.z) * q;
      }
      if (!landed || t < T3 + GATHER.rest) return false;
      done();
      return true;
    });
  }

  // --- Wren ---------------------------------------------------------------------------------------------------------

  /**
   * (DgxYfTJySSi) A blue orb in front of him (a white flash as it forms) rolls toward the crosshair; the light drains
   * to night blue; what it passes (mobs, planks, roof tiles, rubble) is dragged in, spun round it and crushed; then it
   * lets go and throws it all out, and the day comes back.
   */
  private azure(s: SpellDef, hand: Vector3, aim: Vector3): void {
    const h = this.h, k = this.k, c = h.controller;
    const way = this.heading(aim);
    const o = new Vector3(c.pos.x, c.pos.y, c.pos.z);
    const reach = Math.max(1.5, Math.min(way.d, AZURE.speed * AZURE.life));
    const orb = new GlowOrb('azure-orb', s.color, { core: 0xeaffff, rings: 4, shell: 0.45 });
    orb.group.scale.setScalar(1.2);
    const pos = new Vector3(o.x + way.x * 1.5, 0, o.z + way.z * 1.5);
    pos.y = h.heightAt(pos.x, pos.z, o.y + 2) + AZURE.height;
    orb.group.position.copy(pos);
    h.scene.add(orb.group);
    const light = h.lights?.hold(s.color, 14, 24);
    const lifted = new Map<Enemy, { a: number; r: number; y: number }>();
    const done = this.keep(() => {
      orb.dispose();
      if (light) light.done = true;
      for (const e of lifted.keys()) e.held = false;
      lifted.clear();
    });
    h.grade?.('azure', AZURE.life);
    h.pulse?.(0.6);
    h.fx.flash(hand, new Color(0xffffff), 3);
    h.audio.spell('vortex');
    let t = 0, d = 1.5, tick = AZURE.tick, tearAt = 0.3, dust = 0;
    this.tasks.push((dt) => {
      t += dt;
      orb.update(dt);
      d = Math.min(reach, d + AZURE.speed * dt);
      pos.x = o.x + way.x * d;
      pos.z = o.z + way.z * d;
      pos.y += (h.heightAt(pos.x, pos.z, pos.y + 1) + AZURE.height - pos.y) * Math.min(1, 6 * dt);
      orb.group.position.copy(pos);
      orb.group.scale.setScalar(1.2 + 0.1 * Math.sin(t * 20));
      if (light) light.pos.copy(pos);
      for (const e of h.enemies) {
        if (lifted.has(e) || !this.liftable(e)) continue;
        const r = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z);
        if (r > AZURE.radius || Math.abs(e.pos.y - pos.y) > 5 || !h.reachable(e, AZURE.radius, pos)) continue;
        e.held = true;
        lifted.set(e, { a: Math.atan2(e.pos.z - pos.z, e.pos.x - pos.x), r, y: e.pos.y });
      }
      for (const [e, m] of lifted) {
        if (!e.alive) { e.held = false; lifted.delete(e); continue; }
        m.r = Math.max(AZURE.core, m.r - 3 * dt);
        m.a += (2 + 6 / Math.max(0.8, m.r)) * dt;
        m.y += (pos.y - 0.7 - m.y) * Math.min(1, 3 * dt);
        e.pos.x = pos.x + Math.cos(m.a) * m.r;
        e.pos.z = pos.z + Math.sin(m.a) * m.r;
        e.pos.y = m.y;
      }
      if ((tick -= dt) <= 0) {
        tick = AZURE.tick;
        for (const e of lifted.keys()) h.hit(e, s.mult, 0, 0.02, new Vector3(e.pos.x, e.pos.y + 0.8, e.pos.z));
        h.fx.sparks(pos, UP, 14, s.color, -5, 0.8);
      }
      if (t >= tearAt) { tearAt = t + 0.35; h.tear?.(pos.x, pos.z, 3.2, 4); }
      this.drawIn(pos, AZURE.radius + 2, 26, dt);
      if ((dust -= dt) <= 0) {
        dust = 0.15;
        const a = Math.random() * Math.PI * 2;
        h.fx.dust(_v.set(pos.x + Math.cos(a) * 4, h.heightAt(pos.x + Math.cos(a) * 4, pos.z + Math.sin(a) * 4, pos.y), pos.z + Math.sin(a) * 4), 0.7);
      }
      if (t < AZURE.life) return false;
      // It lets go: everything it held is thrown out every way.
      for (const [e, m] of lifted) {
        e.held = false;
        h.hit(e, s.mult * 2, 6, 0.08, new Vector3(e.pos.x, e.pos.y + 0.8, e.pos.z));
        fling(e, Math.cos(m.a) * AZURE.out, 7, Math.sin(m.a) * AZURE.out);
      }
      lifted.clear();
      this.spitOut(pos, AZURE.radius + 2, 13);
      k.boom(pos, s.color, 2.4, 0.7);
      h.pulse?.(0.5);
      h.audio.spell('whoomph');
      done();
      return true;
    });
  }

  /**
   * (DgiMwGhKfYd) A spear of crackling blue-white lightning forms in his raised hand, a blue rune disc behind it; he
   * throws it and it bursts where aimed into a wide web of bolts. For a few seconds after, while he is in the air or
   * dashing, bolts rain on the ground under him.
   */
  private spear(s: SpellDef, hand: Vector3, aim: Vector3): void {
    const h = this.h, c = h.controller, k = this.k;
    const way = this.heading(aim);
    c.yaw = Math.atan2(way.z, way.x);
    const spear = spearOf();
    h.scene.add(spear);
    const done = this.keep(() => disposeGroup(spear));
    const to = aim.clone();
    k.runes.tip(new Vector3(hand.x - way.x * 0.5, hand.y + 0.5, hand.z - way.z * 0.5), to, s.color, SPEAR.charge + 0.1);
    h.audio.spell('charge');
    let t = 0, crackle = 0;
    const held = new Vector3();
    const charge: Task = (dt) => {
      t += dt;
      held.set(c.pos.x - Math.sin(c.yaw) * 0.25, c.pos.y + 2.1, c.pos.z + Math.cos(c.yaw) * 0.25);
      spear.position.copy(held);
      spear.quaternion.setFromUnitVectors(UP, _v.subVectors(to, held).normalize());
      if ((crackle -= dt) <= 0) {
        crackle = 0.07;
        const a = new Vector3().copy(held).addScaledVector(_v, (Math.random() - 0.5) * 2);
        const b = new Vector3(a.x + (Math.random() - 0.5) * 0.8, a.y + (Math.random() - 0.5) * 0.8, a.z + (Math.random() - 0.5) * 0.8);
        this.lightning.strike(a, b, BOLT, 0.12);
      }
      if (t < SPEAR.charge) return false;
      this.throwSpear(s, spear, held.clone(), to, done);
      return true;
    };
    this.tasks.push(charge);
    this.own.set(charge, done);
  }

  private throwSpear(s: SpellDef, spear: ReturnType<typeof spearOf>, from: Vector3, to: Vector3, done: () => void): void {
    const h = this.h, c = h.controller;
    const T = Math.max(0.1, from.distanceTo(to) / SPEAR.speed);
    let t = 0;
    h.audio.spell('whoosh');
    this.tasks.push((dt) => {
      t += dt;
      spear.position.lerpVectors(from, to, Math.min(1, t / T));
      h.fx.sparks(spear.position, UP, 2, s.color, 1, 1);
      if (t < T) return false;
      done();
      this.burst(s, to);
      return true;
    });
    // The rain under him while he is in the air (his own: it ends with his turn).
    let rt = 0, every = 0, n = 0;
    const rain: Task = (dt) => {
      rt += dt;
      if ((c.mode !== 'ground' || c.dashLeft > 0) && (every -= dt) <= 0) {
        every = SPEAR.every;
        const p = this.ground(new Vector3(c.pos.x + (Math.random() - 0.5) * 1.6, c.pos.y, c.pos.z + (Math.random() - 0.5) * 1.6), 1);
        this.lightning.strike(new Vector3(p.x + (Math.random() - 0.5) * 3, p.y + 16, p.z + (Math.random() - 0.5) * 3), p, BOLT, 0.4);
        this.hitAt(p, 1.8, s.mult * 0.35, 2, new Set());
        h.fx.shock(p, s.color, 1.8, 0.3);
        h.fx.sparks(p, UP, 10, s.color, 5, 1);
        h.dig(p.x, p.z, 0.4, 0.04, 'burnt');
        if (n++ % 2 === 0) h.audio.spell('zap');
      }
      return rt >= SPEAR.rain;
    };
    this.tasks.push(rain);
    this.own.set(rain, () => {});
  }

  /** Where the spear lands: a web of bolts across the ground, everything in it struck. */
  private burst(s: SpellDef, at: Vector3): void {
    const h = this.h, k = this.k;
    const struck = k.blast(at, SPEAR.radius, s.mult, 5, 0.1);
    k.boom(at, s.color, 2.2, 0.6);
    const mid = new Vector3(at.x, at.y + 0.6, at.z);
    for (let i = 0; i < SPEAR.bolts; i++) {
      const a = (i / SPEAR.bolts) * Math.PI * 2 + Math.random() * 0.6, r = SPEAR.radius * (0.7 + Math.random() * 0.5);
      this.lightning.strike(mid, this.ground(new Vector3(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r)), BOLT, 0.3);
    }
    for (const e of struck.slice(0, 4)) this.lightning.strike(mid, new Vector3(e.pos.x, e.pos.y + 1, e.pos.z), BOLT, 0.25);
    h.grade?.('storm', 1.2);
    h.lights?.flash(_v.set(at.x, at.y + 2, at.z), 0xcfe0ff, 60, 30, 0.35);
    h.pulse?.(0.5);
    h.dig(at.x, at.z, 1.4, 0.2, 'burnt');
    h.audio.spell('zap');
  }

  // --- Orlan --------------------------------------------------------------------------------------------------------

  /**
   * (DgW6VFjhHy_) He raises his staff; a small sun forms over it and swells into a huge one while a golden rune circle
   * opens on the ground at the crosshair; he hurls it down: a white flash, a dome of fire, the field left black and
   * burning, steam rising.
   */
  private zenith(s: SpellDef, aim: Vector3): void {
    const h = this.h, c = h.controller, k = this.k, R = ZENITH.radius;
    const at = this.ground(aim.clone());
    const sun = new GlowOrb('zenith-sun', 0xffa020, { core: 0xfff2c0, rings: 0, shell: 0.55, halo: 0.2 });
    sun.group.scale.setScalar(0.2);
    h.scene.add(sun.group);
    const light = h.lights?.hold(0xffb040, 0, 40);
    k.runes.cast(at, s.color, { radius: R, hold: ZENITH.grow + ZENITH.fly });
    const dome = domeOf('zenith-dome', 0xffa040, false);
    dome.position.copy(at);
    dome.visible = false;
    h.scene.add(dome);
    const done = this.keep(() => { sun.dispose(); if (light) light.done = true; dome.removeFromParent(); dome.material.dispose(); });
    const from = new Vector3();
    let t = 0, hit = false, spark = 0;
    h.audio.spell('charge');
    this.tasks.push((dt) => {
      t += dt;
      sun.update(dt);
      if (t < ZENITH.grow) {
        const u = t / ZENITH.grow, size = 0.2 + (ZENITH.size - 0.2) * (1 - (1 - u) * (1 - u));
        sun.group.scale.setScalar(size);
        sun.group.position.set(c.pos.x, c.pos.y + 2.6 + size * 1.15, c.pos.z);
        from.copy(sun.group.position);
        if (light) { light.pos.copy(from); light.intensity = 6 + 26 * u; }
        if ((spark -= dt) <= 0) { spark = 0.1; h.fx.sparks(from, UP, 6, 0xffc040, 3, 1); }
        return false;
      }
      if (t < ZENITH.grow + ZENITH.fly) {
        const u = (t - ZENITH.grow) / ZENITH.fly;
        sun.group.position.lerpVectors(from, _v.set(at.x, at.y + ZENITH.size * 0.4, at.z), u * u);
        if (light) light.pos.copy(sun.group.position);
        return false;
      }
      if (!hit) {
        hit = true;
        sun.dispose();
        if (light) light.done = true;
        h.pulse?.(1);
        h.lights?.flash(_v.set(at.x, at.y + 3, at.z), 0xfff4e0, 90, 60, 0.6);
        k.explosions.burst(_v.set(at.x, at.y + 1.2, at.z), R * 1.05, { hot: 0xffc860, smoke: 1.5, density: 16 });
        k.blast(at, R, s.mult, 12, 0.14);
        k.boom(at, s.color, R * 0.55, 1.3);
        h.smash(at.x, at.y + 1, at.z, R * 0.45, 'skill');
        h.dig(at.x, at.z, R * 0.85, 0.7, 'burnt');
        k.fires.ignite(at, R, 26, (x, z) => h.heightAt(x, z, at.y + 2), [8, 14]);
        h.smoke?.(at, R * 0.7, 0xcfc6bc, 6);
        h.audio.spell('whoomph');
        h.audio.spell('rumble');
        dome.visible = true;
      }
      // The dome of fire, out to its edge and gone.
      const u = (t - ZENITH.grow - ZENITH.fly) / 1.4;
      dome.scale.setScalar(R * Math.min(1, u * 3.5));
      dome.material.opacity = 0.85 * (1 - u);
      if (u < 1) return false;
      done();
      return true;
    });
  }

  /** (DgaeJYgTh5V) Rune circles stack up over the target, then a fireball blast fills the view and leaves the field burning. */
  private explosion(s: SpellDef, aim: Vector3): void {
    const h = this.h, k = this.k, R = EXPLOSION.radius;
    const at = this.ground(aim.clone());
    k.runes.cast(at, s.color, { radius: 4.5, stack: 4, height: 15, hold: EXPLOSION.lead });
    const light = h.lights?.hold(0xff7a30, 0, 30);
    light?.pos.set(at.x, at.y + 6, at.z);
    const done = this.keep(() => { if (light) light.done = true; });
    h.audio.spell('charge');
    let t = 0, spark = 0;
    this.tasks.push((dt) => {
      t += dt;
      if (t < EXPLOSION.lead) {
        if (light) light.intensity = 20 * (t / EXPLOSION.lead);
        if ((spark -= dt) <= 0) { spark = 0.08; h.fx.sparks(_v.set(at.x, at.y + Math.random() * 14, at.z), UP, 6, s.color, 3, 1); }
        return false;
      }
      done();
      k.explosions.burst(_v.set(at.x, at.y + 1.5, at.z), R * 1.25, { hot: 0xffa040, smoke: 1.6, density: 18 });
      k.explosions.burst(_v.set(at.x, at.y + R * 0.9, at.z), R * 0.8, { hot: 0xffd080, smoke: 1 });
      k.blast(at, R, s.mult, 12, 0.14);
      k.boom(at, s.color, R * 0.7, 1.4);
      h.smash(at.x, at.y + 1, at.z, R * 0.55, 'skill');
      h.smash(at.x, at.y + 5, at.z, R * 0.45, 'skill');
      h.dig(at.x, at.z, R * 0.8, 0.6, 'burnt');
      k.fires.ignite(at, R * 1.1, 30, (x, z) => h.heightAt(x, z, at.y + 2));
      h.pulse?.(0.9);
      h.lights?.flash(_v.set(at.x, at.y + 3, at.z), 0xffb060, 80, 50, 0.6);
      h.smoke?.(at, R * 0.8, 0x2a1a14, 5);
      h.audio.spell('whoomph');
      h.audio.spell('rumble');
      return true;
    });
  }

  /**
   * (DgaeJYgTh5V) A purple orb ringed round is charged in his hand, then fired: it flies straight on, boring a round
   * hole through every wall, tower and mob in its line, at the height it was fired (or up to what he aims at).
   */
  private hollow(s: SpellDef, aim: Vector3): void {
    const h = this.h, c = h.controller;
    const way = this.heading(aim);
    c.yaw = Math.atan2(way.z, way.x);
    const orb = new GlowOrb('hollow-orb', s.color, { core: 0xf4e4ff, rings: 2, shell: 0.5 });
    orb.group.scale.setScalar(0.15);
    h.scene.add(orb.group);
    const done = this.keep(() => orb.dispose());
    const p = new Vector3();
    let t = 0;
    h.audio.spell('charge');
    const charge: Task = (dt) => {
      t += dt;
      orb.update(dt);
      p.set(c.pos.x + Math.cos(c.yaw) * 0.8, c.pos.y + 1.5, c.pos.z + Math.sin(c.yaw) * 0.8);
      orb.group.position.copy(p);
      orb.group.scale.setScalar(0.2 + 0.6 * Math.min(1, t / HOLLOW.charge));
      h.fx.sparks(p, UP, 2, s.color, -2, 1);
      if (t < HOLLOW.charge) return false;
      this.hollowFly(s, orb, p.clone(), aim, done);
      return true;
    };
    this.tasks.push(charge);
    this.own.set(charge, done);
  }

  private hollowFly(s: SpellDef, orb: GlowOrb, from: Vector3, aim: Vector3, done: () => void): void {
    const h = this.h, k = this.k;
    const dir = new Vector3(aim.x, Math.max(aim.y + 1.2, from.y), aim.z).sub(from);
    if (dir.lengthSq() < 0.25) dir.set(Math.cos(h.controller.yaw), 0, Math.sin(h.controller.yaw));
    dir.normalize();
    const once = new Set<Enemy>();
    const trail: Vector3[] = [from.clone()];
    let d = 0, next = 0, mark = 0;
    h.audio.spell('whoosh');
    this.tasks.push((dt) => {
      orb.update(dt);
      const end = Math.min(HOLLOW.reach, d + HOLLOW.speed * dt);
      while (next <= end) {
        const q = from.clone().addScaledVector(dir, next);
        h.smash(q.x, q.y, q.z, HOLLOW.bore, 'skill');
        for (const e of this.hitAt(q, HOLLOW.bore, s.mult, 4, once)) h.fx.flash(_v.set(e.pos.x, e.pos.y + 1, e.pos.z), new Color(s.color), 1.6);
        next += HOLLOW.step;
      }
      d = end;
      orb.group.position.copy(from).addScaledVector(dir, d);
      if ((mark -= dt) <= 0) {
        mark = 0.04;
        trail.push(orb.group.position.clone());
        if (trail.length > 7) trail.shift();
        k.water.ribbon(trail, { width: 0.8, life: 0.45, color: s.color });
      }
      if (d < HOLLOW.reach) return false;
      k.boom(orb.group.position, s.color, 1.4, 0.2);
      done();
      return true;
    });
  }

  /**
   * (Dgnxo3hu1f4) A bolt splits the air before him and a tall jagged tear opens there, white-hot at its rim; through it
   * is the place he aimed at, far off. Walk through it and he is there. Left alone, it closes.
   */
  private rift(aim: Vector3): void {
    const h = this.h, c = h.controller;
    const way = this.heading(aim);
    const dest = way.d <= RIFT.reach ? aim.clone() : this.ground(new Vector3(c.pos.x + way.x * RIFT.reach, aim.y, c.pos.z + way.z * RIFT.reach), 4);
    const at = this.ground(new Vector3(c.pos.x + way.x * RIFT.ahead, c.pos.y, c.pos.z + way.z * RIFT.ahead), 1.5);
    const fx = new RiftFx('rift', RIFT.width, RIFT.height);
    fx.mesh.position.set(at.x, at.y + RIFT.height / 2 + 0.1, at.z);
    // (Its face turned to him: the plane's front is its local +z.)
    fx.mesh.rotation.y = Math.atan2(-way.x, -way.z);
    fx.cam.position.set(dest.x - way.x * 1.5, dest.y + 1.7, dest.z - way.z * 1.5);
    fx.cam.lookAt(dest.x + way.x * 12, dest.y + 1.4, dest.z + way.z * 12);
    fx.cam.updateMatrixWorld();
    fx.seen = !!h.peek;
    h.scene.add(fx.mesh);
    this.lightning.strike(new Vector3(at.x, at.y + RIFT.height + 3, at.z), new Vector3(at.x, at.y, at.z), 0xeaf4ff, 0.5);
    h.lights?.flash(_v.set(at.x, at.y + 2, at.z), 0xeaf4ff, 40, 20, 0.3);
    h.audio.spell('zap');
    const done = this.keep(() => fx.dispose());
    const side = () => (c.pos.x - at.x) * way.x + (c.pos.z - at.z) * way.z;
    let before = side(), t = 0, closing = -1, frame = 0;
    this.tasks.push((dt) => {
      t += dt;
      fx.update(dt);
      if (closing < 0) fx.open = Math.min(1, t / RIFT.open);
      else {
        fx.open = Math.max(0, 1 - (t - closing) / 0.3);
        if (fx.open <= 0) { done(); return true; }
      }
      if (h.peek && (frame++ & 1) === 0) h.peek(fx.cam, fx.target, fx.mesh);
      if (closing >= 0) return false;
      const now = side();
      const lat = Math.abs((c.pos.x - at.x) * -way.z + (c.pos.z - at.z) * way.x);
      if (t >= RIFT.open * 0.6 && before < 0 && now >= 0 && lat < RIFT.width / 2 && c.pos.y > at.y - 1 && c.pos.y < at.y + RIFT.height) {
        // Through: he steps out at the far end (a friend's rift replayed here moves only their own body, by the net).
        if (!h.moveOnly) {
          h.blink?.(dest.x + way.x * 0.6, dest.y, dest.z + way.z * 0.6, Math.atan2(way.z, way.x));
          this.lightning.strike(new Vector3(dest.x, dest.y + 8, dest.z), dest, 0xeaf4ff, 0.4);
          h.fx.flash(_v.set(dest.x, dest.y + 1.2, dest.z), new Color(0xeaf4ff), 3);
          h.fx.sparks(_v, UP, 24, 0xeaf4ff, 5, 1);
          h.audio.spell('whoosh');
        }
        closing = t;
      }
      before = now;
      if (t >= RIFT.life) closing = t;
      return false;
    });
  }
}
