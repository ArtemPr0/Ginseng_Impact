/**
 * The second spell page (Shift+1-7; playtest 2026-11-17: "copy all abilities from the 2 videos, tailored to the game"):
 * the Flowbound reels' moves, seven per hero. Sir Aldric bends earth (v1: spike rings, spike rows, a ripped-up
 * boulder, pillars kicked forward, a slab of earth for cover, a dust kick, stone armour); Orlan bends fire (v1/v2: fire
 * jets to fly on, a sweeping wave, a ring, a column, a dash on a trail of fire, a burning body, a flaming fist); Wren
 * bends water and ice (v2: an ice ramp, a water shield, a burst of ice shards, a water whip, wave surfing, an ice
 * wall, thrown ice discs). Each move is a few short tasks run every step (they end themselves); what they draw is the
 * spell system's own (spikes, explosions, ground fire, ice shards) and bent water (WaterFx).
 *
 * The third page (Alt+1-7, round 9) is the second set of Flowbound reels: Sir Aldric's standing stones and rubble
 * wave (DfzobEFAvlx), Wren's whirlwind and wind dash (DfqmKWQt6sl) and his ice surf (DfwNbybgw7w, player/IceSurf), and
 * Sir Aldric's Moonfall (DfOUPIOuc6E): the red moon he calls down and splits with one thrust.
 */
import { Vector3, type Object3D } from 'three';
import type { CasterStamp, SpellHost } from './SpellCast';
import type { SpellDef } from './Spells';
import type { Enemy } from './Enemy';
import type { SpikeField } from '../render/SpikeField';
import type { WaterFx } from '../render/WaterFx';
import type { Explosions } from '../render/Explosion';
import type { GroundFires } from '../render/GroundFire';
import { flightPoint } from './Aim';
import { FallingMoon, disposeMeteor, meteorHead } from '../render/Moonfall';

/** What the spell system lends the moves. */
export interface ReelKit {
  blast(at: Vector3, r: number, mult: number, knock: number, stop?: number, skip?: Set<Enemy>): Enemy[];
  boom(at: Vector3, color: number, r: number, shake: number): void;
  /** An earth impact: dust, grit and a shock ring, no flash. */
  quake(at: Vector3, r: number, shake: number, dust?: { color: number; smoke: number }): void;
  spikes(): SpikeField;
  ice(): SpikeField;
  /** Standing stones (the ruin column, grey). */
  stones(): SpikeField;
  water: WaterFx;
  explosions: Explosions;
  fires: GroundFires;
  iceBurst(at: Vector3, s: SpellDef): void;
  /** A shot flying from `from` to `to` in T seconds on `arc`; it lands through ReelMoves.land. */
  shot(s: SpellDef, from: Vector3, to: Vector3, T: number, arc: number): void;
  /** The mob nearest the line from `from` toward `aim` (Chain Hook's search). */
  lineTarget(from: Vector3, aim: Vector3): Enemy | null;
  /** Whom the blows land as now, and to switch it (SpellCast's caster stamps, review C3). */
  who?(): CasterStamp | null;
  as?(who: CasterStamp | null): void;
}

/**
 * Pulls `e` by (dx, dz) in steps of at most `step` m through its own safe move (Enemy.shove: never into a wall, off a
 * drop, or out of its ground), stopping at the first step refused (review C11).
 */
export function pullBy(e: Pick<Enemy, 'pos' | 'shove'>, dx: number, dz: number, step = 0.4): void {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / step));
  for (let i = 0; i < n; i++) {
    const x = e.pos.x, z = e.pos.z;
    e.shove(dx / n, dz / n);
    if (e.pos.x === x && e.pos.z === z) return;
  }
}

const FIRE = 0xff6a1a;
/** Earth moves' dust and grit (their bursts are this, never a white-hot fire cloud). */
export const EARTH_DUST = 0xd8c09a;
const DUST = EARTH_DUST;
const UP = new Vector3(0, 1, 0);
/** Walls and ramps: how long they stand (s). */
const EARTH_WALL_S = 6, SHIELD_S = 6, ICE_WALL_S = 8, RAMP_S = 8;
/** Water Whip's reach (m): its aim preview's lane is as long. */
export const WHIP_REACH = 14;
/** Standing Stones (DfzobEFAvlx 21-33 s): how many tall stones ring him, how far out, how tall, how long they stand. */
export const STONES = { count: 10, radius: 4.2, height: 3.6, life: 8 } as const;
/** Rubble Wave: how far it can run (m) and how fast (m/s). */
export const RUBBLE = { reach: 16, speed: 15 } as const;
/** Wren's Wind Dash: how far (m) in how long (s); the Whirlwind's spin (s) and how far round him it turns shots. */
export const WIND = { dash: 11, dashTime: 0.35, spin: 2.5, deflect: 3 } as const;
const WIND_WHITE = 0xe8f6ff;
/**
 * Moonfall (DfOUPIOuc6E): the moon (this radius, m) comes down from `high` to `low` over the crosshair in `fall` seconds
 * while a meteor lands every `every` s inside `radius`; then his thrust splits it, striking everything within `radius`,
 * and its halves burn out over `after` s.
 */
export const MOONFALL = { size: 5, high: 46, low: 13, fall: 2.4, every: 0.16, radius: 7, after: 1.6 } as const;

type Task = (dt: number) => boolean;

const _v = new Vector3();
const _w = new Vector3();

export class ReelMoves {
  private readonly tasks: Task[] = [];
  private tags = 0;
  /** Colliders standing until their task takes them down (run at once by release). */
  private readonly standing = new Set<() => void>();
  /** Tasks that act on the caster's own body (the whirlwind's spin): they end with that hero's turn (endSelf). */
  private readonly own = new Set<Task>();
  /** Each task's caster (review C3): its blows land as them. */
  private readonly whoOf = new WeakMap<Task, CasterStamp | null>();

  constructor(private readonly h: SpellHost, private readonly k: ReelKit) {}

  /** Tasks still running (tests). */
  get running(): number { return this.tasks.length; }

  update(dt: number): void {
    for (let i = this.tasks.length - 1; i >= 0; i--) {
      const task = this.tasks[i], who = this.whoOf.get(task) ?? null;
      this.k.as?.(who);
      const done = task(dt);
      this.stampFrom(0, who);
      if (done) { this.own.delete(task); this.tasks.splice(i, 1); }
    }
    this.k.as?.(null);
  }

  /** Tasks from index `from` on that have no caster yet are `who`'s. */
  private stampFrom(from: number, who: CasterStamp | null): void {
    for (let i = from; i < this.tasks.length; i++) if (!this.whoOf.has(this.tasks[i])) this.whoOf.set(this.tasks[i], who);
  }

  /** A task on the caster's own body: it ends with their turn (endSelf). */
  private self(task: Task): void {
    this.tasks.push(task);
    this.own.add(task);
  }

  /** Removers standing until `task` takes them down, or at release (whichever first). */
  private standUntil(removers: Array<() => void>): () => void {
    const down = () => { if (!this.standing.delete(down)) return; for (const f of removers) f(); };
    this.standing.add(down);
    return down;
  }

  /** The hero who cast is off the field (switched out, fallen, moved away): what moves their body stops. */
  endSelf(): void {
    for (let i = this.tasks.length - 1; i >= 0; i--) if (this.own.has(this.tasks[i])) this.tasks.splice(i, 1);
    this.own.clear();
  }

  /** Done with (its player left): every collider still standing comes down now, and nothing runs on. */
  release(): void {
    for (const f of this.standing) f();
    this.standing.clear();
    this.own.clear();
    this.tasks.length = 0;
  }

  /** Takes `removers` down after `seconds` (or at release). */
  private expire(removers: Array<() => void>, seconds: number): void {
    let t = 0;
    const down = () => { for (const f of removers) f(); this.standing.delete(down); };
    this.standing.add(down);
    this.tasks.push((dt) => { if ((t += dt) < seconds) return false; down(); return true; });
  }

  // --- helpers ------------------------------------------------------------------------------------------------------

  private ground(p: Vector3, above = 2): Vector3 { p.y = this.h.heightAt(p.x, p.z, p.y + above); return p; }

  /** The flat way from the hero to `aim` (his facing when it is on him). */
  private heading(aim: Vector3): { x: number; z: number; d: number } {
    const c = this.h.controller;
    const dx = aim.x - c.pos.x, dz = aim.z - c.pos.z, d = Math.hypot(dx, dz);
    return d > 0.5 ? { x: dx / d, z: dz / d, d } : { x: Math.cos(c.yaw), z: Math.sin(c.yaw), d: 0 };
  }

  private canToss(e: Enemy): boolean { return !e.def.boss && !e.def.flying && e.def.speed > 0; }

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

  /** A row of solid posts from `a` to `b`, `top` metres over the ground, that go after `seconds`. */
  private posts(a: Vector3, b: Vector3, step: number, r: number, top: number, seconds: number): void {
    if (!this.h.solid) return;
    const removers: Array<() => void> = [];
    const n = Math.max(1, Math.round(a.distanceTo(b) / step));
    for (let i = 0; i <= n; i++) {
      const p = this.ground(new Vector3().lerpVectors(a, b, i / n));
      removers.push(this.h.solid(p.x, p.z, r, p.y + top));
    }
    this.expire(removers, seconds);
  }

  /** A packed row of rocks (or ice) along a line through `at` across `yaw`, `width` long, standing `seconds`. */
  private rockRow(field: SpikeField, at: Vector3, side: { x: number; z: number }, width: number, tall: number, seconds: number, tag: string): void {
    for (let s = -width / 2; s <= width / 2 + 1e-3; s += 0.45) {
      const p = this.ground(new Vector3(at.x + side.x * (s + (Math.random() - 0.5) * 0.2), at.y, at.z + side.z * (s + (Math.random() - 0.5) * 0.2)), 3);
      const mid = 1 - Math.abs(s) / (width * 0.6);
      field.raise(p, { height: tall * (0.75 + 0.3 * mid) + Math.random() * 0.5, width: 0.6 + Math.random() * 0.35, delay: Math.abs(s) * 0.04, life: seconds, tag,
        lean: { x: (Math.random() - 0.5) * 0.3, z: (Math.random() - 0.5) * 0.3 } });
    }
  }

  /**
   * A front running from `from` along `dir` for `len` metres at `speed`: every `step` metres `onStep` runs at the
   * front's ground point.
   */
  private run(from: Vector3, dir: { x: number; z: number }, len: number, speed: number, step: number, onStep: (at: Vector3, d: number) => void): void {
    let d = 0, next = step * 0.5;
    this.tasks.push((dt) => {
      d = Math.min(len, d + speed * dt);
      while (next <= d) {
        onStep(this.ground(new Vector3(from.x + dir.x * next, from.y, from.z + dir.z * next)), next);
        next += step;
      }
      return d >= len;
    });
  }

  // --- the moves ----------------------------------------------------------------------------------------------------

  cast(s: SpellDef, hand: Vector3, aim: Vector3): void {
    const n = this.tasks.length;
    this.castNow(s, hand, aim);
    this.stampFrom(n, this.k.who?.() ?? null);
  }

  private castNow(s: SpellDef, hand: Vector3, aim: Vector3): void {
    const h = this.h, c = h.controller, k = this.k;
    const me = new Vector3(c.pos.x, c.pos.y, c.pos.z);
    const way = this.heading(aim);
    const side = { x: -way.z, z: way.x };
    switch (s.id) {
      // Sir Aldric -------------------------------------------------------------------------------------------------
      case 'stone-ring': {
        // He kneels and strikes: two rings of spikes burst up round him, leaning out, flinging what is near.
        for (const [r, n, tall] of [[2.2, 12, 1.6], [3.6, 16, 2.2]] as const) {
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
            const p = this.ground(new Vector3(me.x + Math.cos(a) * r, me.y, me.z + Math.sin(a) * r));
            k.spikes().raise(p, { height: tall + Math.random() * 0.8, width: 0.55 + Math.random() * 0.3, delay: r * 0.03, life: 1.8, lean: { x: Math.sin(a) * 0.5, z: -Math.cos(a) * 0.5 } });
          }
        }
        for (const e of k.blast(me, s.radius, s.mult, 6, 0.12)) if (e.alive && this.canToss(e)) e.leap(0.6, 2.2);
        h.fx.dust(me, 2.5);
        h.fx.shock(me, s.color, s.radius * 1.4, 0.5);
        h.smash(me.x, me.y + 0.5, me.z, s.radius * 0.6, 'skill');
        h.shake(0.6);
        h.audio.spell('rumble');
        break;
      }
      case 'spike-row': {
        // A long row of spikes races out to the crosshair (up to 18 m).
        const once = new Set<Enemy>();
        const len = Math.max(4, Math.min(18, way.d || 12));
        this.run(me, way, len, 30, 0.7, (at, d) => {
          for (let i = 0; i < 2; i++) {
            const o = (i - 0.5) * 0.45;
            k.spikes().raise(new Vector3(at.x + side.x * o, at.y, at.z + side.z * o), { height: 1 + Math.random() * 0.9 + d * 0.04, width: 0.45 + Math.random() * 0.25, delay: 0, life: 1.4,
              lean: { x: way.x * 0.25 + (Math.random() - 0.5) * 0.2, z: way.z * 0.25 + (Math.random() - 0.5) * 0.2 } });
          }
          for (const e of this.hitAt(at, s.radius, s.mult, 3, once)) if (e.alive && this.canToss(e)) e.leap(0.4, 1.4);
          h.fx.dust(at, 0.6);
          h.smash(at.x, at.y + 0.3, at.z, 0.9, 'skill');
        });
        h.shake(0.35);
        h.audio.spell('rumble');
        break;
      }
      case 'boulder': {
        // Torn up out of the ground at his feet and hurled on a high arc at the crosshair.
        const from = this.ground(new Vector3(me.x + way.x * 1.2, me.y, me.z + way.z * 1.2));
        for (let i = 0; i < 5; i++) k.spikes().raise(new Vector3(from.x + (Math.random() - 0.5) * 1.4, from.y, from.z + (Math.random() - 0.5) * 1.4), { height: 0.7 + Math.random() * 0.5, width: 0.45, delay: 0, life: 0.6 });
        h.fx.dust(from, 1.5);
        h.dig(from.x, from.z, 1.2, 0.4);
        const to = aim.clone();
        const T = Math.max(0.4, from.distanceTo(to) / 18);
        const src = h.model?.('boulder') ?? null;
        const rock: Object3D | null = src ? src.clone(true) : null;
        if (rock) { rock.scale.setScalar(1.3); h.scene.add(rock); }
        let t = 0;
        const start = from.clone().setY(from.y + 1.6);
        this.tasks.push((dt) => {
          t += dt;
          const f = Math.min(1, t / T);
          if (rock) { flightPoint(start, to, f, 3, rock.position); rock.rotation.x += dt * 6; rock.rotation.z += dt * 3; }
          if (f < 1) return false;
          rock?.removeFromParent();
          k.blast(to, s.radius, s.mult, 6, 0.12);
          k.quake(to, s.radius, 0.6);
          h.smash(to.x, to.y + 0.6, to.z, 2.5, 'heavy');
          h.dig(to.x, to.z, 2, 0.6);
          for (const sim of h.debris()) sim.blast(to.x, to.y, to.z, 4, 7);
          return true;
        });
        h.audio.spell('charge');
        break;
      }
      case 'pillars': {
        // Three pillars of rock rise before him (solid), and he kicks them forward as a volley of stone.
        const base = new Vector3(me.x + way.x * 2.6, me.y, me.z + way.z * 2.6);
        const spots = [-1.7, 0, 1.7].map((o) => this.ground(new Vector3(base.x + side.x * o, me.y, base.z + side.z * o)));
        const tag = `pillars${this.tags++}`;
        const removers: Array<() => void> = [];
        for (const p of spots) {
          k.spikes().raise(p, { height: 3.4, width: 1.15, delay: 0, life: 0.8, tag, lean: { x: 0, z: 0 } });
          if (h.solid) removers.push(h.solid(p.x, p.z, 0.65, p.y + 3.4));
          h.fx.dust(p, 1.2);
        }
        const down = this.standUntil(removers);
        let t = 0;
        this.tasks.push((dt) => {
          if ((t += dt) < 0.8) return false;
          down();
          k.spikes().drop(tag);
          h.shake(0.4);
          h.audio.spell('rumble');
          const once = new Set<Enemy>();
          const src = h.model?.('boulder') ?? null;
          for (const p of spots) {
            const rock = src ? src.clone(true) : null;
            if (rock) { rock.scale.setScalar(1.1); h.scene.add(rock); }
            this.run(p, way, 14, 22, 0.5, (at, d) => {
              if (rock) { rock.position.set(at.x, at.y + 0.9, at.z); rock.rotation.x += 0.6; }
              h.fx.dust(at, 0.5);
              this.hitAt(at, s.radius, s.mult, 8, once);
              if (d >= 13.5) rock?.removeFromParent();
            });
          }
          return true;
        });
        break;
      }
      case 'earth-wall': {
        // A tall slab of raw earth heaves up right before him: cover, solid, for six seconds.
        const at = new Vector3(me.x + way.x * 2.4, me.y, me.z + way.z * 2.4);
        const tag = `earthwall${this.tags++}`;
        this.rockRow(k.spikes(), at, side, 4, 4, EARTH_WALL_S, tag);
        this.posts(new Vector3(at.x - side.x * 2, at.y, at.z - side.z * 2), new Vector3(at.x + side.x * 2, at.y, at.z + side.z * 2), 0.8, 0.55, 4, EARTH_WALL_S);
        for (let o = -2; o <= 2; o += 1) h.dig(at.x + side.x * o, at.z + side.z * o, 0.8, 0.2, 'burnt');
        h.fx.dust(at, 2);
        h.shake(0.5);
        h.audio.spell('rumble');
        break;
      }
      case 'dust-kick': {
        // A kick into the ground: a wave of dust and grit blasts the cone in front of him back.
        const cos = Math.cos(0.9);
        for (const e of h.enemies.slice()) {
          if (!e.alive) continue;
          const dx = e.pos.x - me.x, dz = e.pos.z - me.z, l = Math.hypot(dx, dz);
          if (l > s.radius + 0.4 || (l > 0.5 && (dx * way.x + dz * way.z) / l < cos) || !h.reachable(e, s.radius + 0.4, me)) continue;
          h.hit(e, s.mult, 9, 0.08, new Vector3(e.pos.x, e.pos.y + 0.8, e.pos.z));
        }
        for (let i = 1; i <= 3; i++) k.explosions.burst(this.ground(new Vector3(me.x + way.x * i * 1.5, me.y, me.z + way.z * i * 1.5)), 1.2 + i * 0.4, { hot: DUST, heat: 0 });
        h.fx.dust(me, 1.4);
        h.shake(0.35);
        h.audio.spell('whoosh');
        break;
      }
      case 'rock-armor': {
        // Plates of stone close over him: half damage for six seconds.
        h.armor?.(6);
        let t = 0, puff = 0;
        this.self((dt) => {
          t += dt;
          if ((puff -= dt) <= 0) { puff = 0.45; h.fx.dust(_v.set(c.pos.x, c.pos.y + 0.6, c.pos.z), 0.6); h.fx.sparks(_v.set(c.pos.x, c.pos.y + 1.2, c.pos.z), UP, 4, s.color, 2, 1); }
          return t >= 6;
        });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          k.spikes().raise(this.ground(new Vector3(me.x + Math.cos(a) * 0.9, me.y, me.z + Math.sin(a) * 0.9)), { height: 0.9, width: 0.5, delay: 0, life: 0.4, lean: { x: -Math.sin(a) * 0.5, z: Math.cos(a) * 0.5 } });
        }
        h.fx.shock(me, s.color, 3, 0.4);
        h.audio.spell('rumble');
        break;
      }
      // Orlan --------------------------------------------------------------------------------------------------------
      case 'fire-jets': {
        // Jets of fire from his feet throw him up; he glides on them for four seconds, flame pouring down.
        c.vel.y = 11;
        c.mode = 'air';
        k.blast(me, s.radius, s.mult, 4, 0.06);
        k.explosions.burst(me, 1.8, { hot: FIRE });
        this.k.fires.ignite(me, 1.6, 8, (x, z) => h.heightAt(x, z, me.y + 2));
        let t = 0;
        this.self((dt) => {
          t += dt;
          if (c.vel.y < -2) c.vel.y = -2;
          h.fx.sparks(_v.set(c.pos.x, c.pos.y + 0.1, c.pos.z), _v.clone().set(0, -1, 0), 4, FIRE, 6, 0.4);
          return t >= 4 || c.mode === 'ground';
        });
        h.audio.spell('whoosh');
        break;
      }
      case 'fire-wave': {
        // A wall of flame five metres wide sweeps out twelve metres before him.
        const once = new Set<Enemy>();
        this.run(me, way, s.radius, 14, 0.9, (at) => {
          for (const o of [-2, 0, 2]) {
            const p = new Vector3(at.x + side.x * o, at.y, at.z + side.z * o);
            k.explosions.burst(p, 1.1, { hot: FIRE });
            this.hitAt(p, 1.4, s.mult, 4, once);
          }
          this.k.fires.ignite(at, 2.4, 4, (x, z) => h.heightAt(x, z, at.y + 2));
        });
        h.audio.spell('whoosh');
        break;
      }
      case 'fire-ring': {
        // Fire bursts up in a ring round the target.
        const at = aim.clone();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          k.explosions.burst(this.ground(new Vector3(at.x + Math.cos(a) * 3.5, at.y, at.z + Math.sin(a) * 3.5)), 1.3, { hot: FIRE });
        }
        k.blast(at, s.radius, s.mult, 5, 0.1);
        this.k.fires.ignite(at, s.radius, 18, (x, z) => h.heightAt(x, z, at.y + 2));
        h.lights?.flash(_v.set(at.x, at.y + 1.5, at.z), FIRE, 16, 12, 0.5);
        h.shake(0.35);
        h.audio.spell('whoomph');
        break;
      }
      case 'fire-column': {
        // A pillar of flame roars up out of the ground at the crosshair, throwing what stands there up.
        const at = aim.clone();
        for (const e of k.blast(at, s.radius, s.mult, 2, 0.12)) if (e.alive && this.canToss(e)) e.leap(0.7, 3);
        h.lights?.flash(_v.set(at.x, at.y + 3, at.z), 0xff8a2a, 20, 16, 0.9);
        let t = 0, next = 0;
        this.tasks.push((dt) => {
          t += dt;
          while (next <= t && next < 1) { k.explosions.burst(new Vector3(at.x, at.y + next * 9, at.z), 1.1 + (1 - next) * 0.6, { hot: 0xff8a2a }); next += 0.08; }
          return t >= 1;
        });
        this.k.fires.ignite(at, 2, 10, (x, z) => h.heightAt(x, z, at.y + 2));
        h.shake(0.45);
        h.audio.spell('whoomph');
        break;
      }
      case 'fire-dash': {
        // A dash on a trail of fire: ten metres in a third of a second, burning what he passes.
        c.dashDir = { x: way.x, z: way.z };
        c.dashLeft = 0.35;
        c.dashSpeedNow = 10 / 0.35;
        c.dashPlant = true;
        const once = new Set<Enemy>();
        this.run(me, way, 10, 10 / 0.35, 0.8, (at) => {
          this.hitAt(at, s.radius, s.mult, 4, once);
          this.k.fires.ignite(at, 0.8, 3, (x, z) => h.heightAt(x, z, at.y + 2));
          h.fx.sparks(_v.copy(at).setY(at.y + 0.6), UP, 6, FIRE, 4, 0.8);
        });
        h.audio.spell('whoosh');
        break;
      }
      case 'flame-body': {
        // He bursts into flame for six seconds: what stands by him burns, twice a second.
        let t = 0, tick = 0;
        this.self((dt) => {
          t += dt;
          h.fx.sparks(_v.set(c.pos.x, c.pos.y + 1 + Math.random(), c.pos.z), UP, 2, s.color, 2.5, 1);
          if ((tick -= dt) <= 0) {
            tick = 0.5;
            const at = new Vector3(c.pos.x, c.pos.y, c.pos.z);
            for (const e of h.enemies.slice()) if (e.alive && h.reachable(e, s.radius, at)) h.hit(e, s.mult, 0.6, 0.02, new Vector3(e.pos.x, e.pos.y + 1, e.pos.z));
          }
          return t >= 6;
        });
        k.explosions.burst(me, 1.4, { hot: s.color });
        h.audio.spell('whoosh');
        break;
      }
      case 'fire-fist': {
        // A flaming fist punched out at the crosshair: it hits hard and throws them back.
        k.shot(s, hand, aim, Math.max(0.12, hand.distanceTo(aim) / 32), 0.3);
        h.audio.spell('whoosh');
        break;
      }
      // Wren ---------------------------------------------------------------------------------------------------------
      case 'ice-ramp': {
        // An ice path rises from his feet ahead of him, up to three metres over ten: walk up it, jump off it.
        const tag = `ramp${this.tags++}`;
        const removers: Array<() => void> = [];
        for (let i = 0; i < 8; i++) {
          const d = 1.2 + i * 1.2;
          const p = this.ground(new Vector3(me.x + way.x * d, me.y, me.z + way.z * d));
          const top = me.y + (i + 1) * 0.4;
          if (top <= p.y) continue;
          k.ice().raise(p, { height: top - p.y, width: 1.4, delay: i * 0.05, life: RAMP_S, tag, lean: { x: -way.z * 0, z: 0 } });
          if (h.solid) removers.push(h.solid(p.x, p.z, 0.8, top));
        }
        this.expire(removers, RAMP_S);
        h.fx.sparks(me, UP, 16, s.color, 4, 1);
        h.audio.spell('frost');
        break;
      }
      case 'water-shield': {
        // A curved wall of water rises before him: it stops what runs at him and pushes it off.
        const pts: Vector3[] = [];
        for (let i = -2; i <= 2; i++) {
          const o = i * 1.1, bow = (1 - (i * i) / 4) * 0.7;
          pts.push(this.ground(new Vector3(me.x + way.x * (2.2 + bow) + side.x * o, me.y, me.z + way.z * (2.2 + bow) + side.z * o)));
        }
        k.water.ribbon(pts, { width: 2.6, life: SHIELD_S, upright: true, color: s.color });
        if (h.solid) {
          const down = this.standUntil(pts.map((p) => h.solid!(p.x, p.z, 0.6, p.y + 2.6)));
          let t = 0;
          this.tasks.push((dt) => {
            t += dt;
            for (const e of h.enemies) if (e.alive) for (const p of pts) {
              const dx = e.pos.x - p.x, dz = e.pos.z - p.z, l = Math.hypot(dx, dz);
              if (l < 1.1 && l > 1e-3) e.shove((dx / l) * 3 * dt, (dz / l) * 3 * dt);
            }
            if (t < SHIELD_S) return false;
            down();
            return true;
          });
        }
        h.audio.spell('whoosh');
        break;
      }
      case 'ice-shards': {
        // A burst of ice shards at the crosshair: they cut, slow, and fly out across the ground.
        const at = aim.clone();
        k.iceBurst(at, s);
        for (const e of k.blast(at, s.radius, s.mult, 4, 0.08)) e.afflict('slow', 3, 0.5);
        h.audio.spell('frost');
        break;
      }
      case 'water-whip': {
        // A whip of water lashes out along his aim, catches the first one on it and drags it to him.
        // (As far as its preview lane reaches: Aim's 'water-whip' lane, WHIP_REACH.)
        const found = k.lineTarget(me, aim);
        const e = found && Math.hypot(found.pos.x - me.x, found.pos.z - me.z) <= WHIP_REACH ? found : null;
        const end = e ? new Vector3(e.pos.x, e.pos.y + 1, e.pos.z) : new Vector3(me.x + way.x * WHIP_REACH, me.y + 1, me.z + way.z * WHIP_REACH);
        const mid = new Vector3().lerpVectors(hand, end, 0.5).setY(Math.max(hand.y, end.y) + 1.2);
        k.water.ribbon([hand.clone(), mid, end], { width: 0.35, life: 0.7, grow: 0.3, color: s.color });
        if (!e) { h.tip?.('No target'); break; }
        let t = 0, struck = false;
        this.tasks.push((dt) => {
          t += dt;
          if (!struck && t >= 0.15) { struck = true; h.hit(e, s.mult, 0, 0.08, end.clone()); }
          if (struck && e.alive && !e.def.boss) {
            const dx = c.pos.x - e.pos.x, dz = c.pos.z - e.pos.z, l = Math.hypot(dx, dz);
            if (l > 2.2) { const k2 = Math.min(1, dt * 9); pullBy(e, dx * k2 * (1 - 2.2 / l), dz * k2 * (1 - 2.2 / l)); }
          }
          return t >= 0.6;
        });
        h.audio.spell('whoosh');
        break;
      }
      case 'wave-surf': {
        // He rides a wave twelve metres forward: it knocks what it meets aside.
        c.dashDir = { x: way.x, z: way.z };
        c.dashLeft = 0.6;
        c.dashSpeedNow = 12 / 0.6;
        c.dashPlant = true;
        const pts = [0, 4, 8, 12].map((d) => this.ground(new Vector3(me.x + way.x * d, me.y, me.z + way.z * d)).setY(me.y + 0.15));
        k.water.ribbon(pts, { width: 2.2, life: 1.2, grow: 0.5, color: s.color });
        const once = new Set<Enemy>();
        this.run(me, way, 12, 20, 0.8, (at) => {
          for (const e of this.hitAt(at, s.radius, s.mult, 2, once)) {
            const sx = (e.pos.x - at.x) * side.x + (e.pos.z - at.z) * side.z >= 0 ? 1 : -1;
            e.shove(side.x * sx * 2.5, side.z * sx * 2.5);
          }
          h.fx.sparks(_v.copy(at).setY(at.y + 0.3), UP, 5, 0xdff6ff, 3, 0.8);
        });
        h.audio.spell('whoosh');
        break;
      }
      case 'ice-wall': {
        // A wall of ice crystals shoots up across the crosshair: solid for eight seconds.
        const at = aim.clone();
        this.rockRow(k.ice(), at, side, 6, 2.6, ICE_WALL_S, `icewall${this.tags++}`);
        this.posts(new Vector3(at.x - side.x * 3, at.y, at.z - side.z * 3), new Vector3(at.x + side.x * 3, at.y, at.z + side.z * 3), 1, 0.6, 2.6, ICE_WALL_S);
        h.fx.sparks(_v.copy(at).setY(at.y + 1), UP, 20, s.color, 5, 1);
        h.audio.spell('frost');
        break;
      }
      case 'ice-discs': {
        // Three blades of ice thrown in a fan: each cuts through all it passes for sixteen metres.
        const src = h.model?.('ice-crystal') ?? h.model?.('purple-crystal') ?? null;
        for (const turn of [-0.2, 0, 0.2]) {
          const dir = { x: way.x * Math.cos(turn) - way.z * Math.sin(turn), z: way.x * Math.sin(turn) + way.z * Math.cos(turn) };
          const disc = src ? src.clone(true) : null;
          if (disc) { disc.scale.set(0.6, 0.15, 0.6); h.scene.add(disc); }
          const once = new Set<Enemy>();
          this.run(me, dir, 16, 28, 0.5, (at, d) => {
            if (disc) { disc.position.set(at.x, at.y + 1.2, at.z); disc.rotation.y += 1.2; }
            this.hitAt(_v.copy(at), s.radius, s.mult, 2, once);
            h.fx.sparks(_v.copy(at).setY(at.y + 1.2), UP, 1, s.color, 1, 0.6);
            if (d >= 15.6) disc?.removeFromParent();
          });
        }
        h.audio.spell('whoosh');
        break;
      }
      // Page 3 (round 9: the second set of Flowbound reels) -----------------------------------------------------------
      case 'standing-stones': {
        // (DfzobEFAvlx 21-33 s) He drives his fist down and a ring of tall grey stones erupts round him, a cage: what
        // stood where they burst up is thrown clear; nothing walks through it until the stones sink again.
        const once = new Set<Enemy>();
        const R = STONES.radius;
        for (let i = 0; i < STONES.count; i++) {
          const a = (i / STONES.count) * Math.PI * 2;
          const p = this.ground(new Vector3(me.x + Math.cos(a) * R, me.y, me.z + Math.sin(a) * R));
          k.stones().raise(p, { height: STONES.height + Math.random() * 0.5, width: 1.3 + Math.random() * 0.2, delay: i * 0.02, life: STONES.life,
            lean: { x: Math.sin(a) * 0.05, z: -Math.cos(a) * 0.05 }, yaw: -a });
          // Low rubble heaped between them: the ring is closed.
          const b = a + Math.PI / STONES.count;
          k.spikes().raise(this.ground(new Vector3(me.x + Math.cos(b) * R, me.y, me.z + Math.sin(b) * R)), { height: 1.3 + Math.random() * 0.4, width: 0.9, delay: i * 0.02 + 0.05, life: STONES.life,
            lean: { x: Math.sin(b) * 0.15, z: -Math.cos(b) * 0.15 } });
          h.fx.dust(p, 0.9);
        }
        // The cage's colliders: the stones, and posts between them so no body slips through.
        const removers: Array<() => void> = [];
        if (h.solid) {
          for (let i = 0; i < STONES.count * 3; i++) {
            const a = (i / (STONES.count * 3)) * Math.PI * 2;
            const p = this.ground(new Vector3(me.x + Math.cos(a) * R, me.y, me.z + Math.sin(a) * R));
            removers.push(h.solid(p.x, p.z, i % 3 === 0 ? 0.62 : 0.5, p.y + (i % 3 === 0 ? STONES.height : 1.5)));
          }
        }
        this.expire(removers, STONES.life);
        // Caught on the ring as it bursts: struck and thrown out, clear of the stones.
        for (const e of h.enemies.slice()) {
          if (!e.alive || once.has(e) || !h.reachable(e, R + 1.2, me)) continue;
          const dx = e.pos.x - me.x, dz = e.pos.z - me.z, d = Math.hypot(dx, dz);
          if (Math.abs(d - R) > 1.2) continue;
          once.add(e);
          h.hit(e, s.mult, 6, 0.1, new Vector3(e.pos.x, e.pos.y + 0.8, e.pos.z));
          if (!e.alive) continue;
          const ux = d > 1e-3 ? dx / d : 1, uz = d > 1e-3 ? dz / d : 0;
          e.shove(ux * (R + 1.6 - d), uz * (R + 1.6 - d));
          if (this.canToss(e)) e.leap(0.7, 2);
        }
        h.fx.shock(me, s.color, R * 1.3, 0.6);
        h.smash(me.x, me.y + 0.5, me.z, 1.2, 'skill');
        h.shake(0.7);
        h.audio.spell('rumble');
        break;
      }
      case 'rubble-wave': {
        // (DfzobEFAvlx 7-14 s) A wave of rubble rolls out along the ground to the crosshair, sweeping what it meets on
        // ahead of it, and bursts at its end in a heap of flying stone.
        const once = new Set<Enemy>();
        const len = Math.max(6, Math.min(RUBBLE.reach, way.d || RUBBLE.reach));
        const end = this.ground(new Vector3(me.x + way.x * len, me.y, me.z + way.z * len));
        this.run(me, way, len, RUBBLE.speed, 0.6, (at, d) => {
          // The crest: a short row of rocks across the front that heave up and sink as it passes.
          for (const o of [-0.9, 0, 0.9]) {
            k.spikes().raise(new Vector3(at.x + side.x * o, at.y, at.z + side.z * o), { height: 0.7 + Math.random() * 0.5 + (o === 0 ? 0.3 : 0), width: 0.7 + Math.random() * 0.3, delay: 0, life: 0.45,
              lean: { x: way.z * 0.35 + (Math.random() - 0.5) * 0.3, z: -way.x * 0.35 + (Math.random() - 0.5) * 0.3 } });
          }
          this.hitAt(at, s.radius, s.mult, 1, once);
          // What it has caught rides the crest on toward its end.
          for (const e of once) {
            if (!e.alive || e.def.boss) continue;
            const ahead = (e.pos.x - me.x) * way.x + (e.pos.z - me.z) * way.z;
            if (ahead > d - 1 && ahead < d + 2.5 && ahead < len) e.shove(way.x * 0.6, way.z * 0.6);
          }
          h.fx.dust(at, 0.7);
          h.dig(at.x, at.z, 0.6, 0.08);
          if (d + 0.6 > len) {
            // Its end: the rubble bursts.
            k.quake(end, 3.4, 0.6);
            for (const e of k.blast(end, 3.4, s.mult * 1.4, 9, 0.12)) if (e.alive && this.canToss(e)) e.leap(0.7, 2.4);
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2;
              k.spikes().raise(this.ground(new Vector3(end.x + Math.cos(a) * 1.2, end.y, end.z + Math.sin(a) * 1.2)), { height: 1.4 + Math.random() * 0.8, width: 0.8, delay: 0, life: 1.4,
                lean: { x: Math.sin(a) * 0.5, z: -Math.cos(a) * 0.5 } });
            }
            h.smash(end.x, end.y + 0.5, end.z, 2.4, 'skill');
            h.smoke?.(end, 2.4, DUST, 3);
            h.shake(0.6);
          }
        });
        h.shake(0.3);
        h.audio.spell('rumble');
        break;
      }
      case 'moonfall': {
        // (DfOUPIOuc6E) A huge red cracked moon comes down over the crosshair, meteors raining
        // round it in streaks of fire; then he thrusts his sword up at it: a white flash, it cracks into glowing lava
        // lines and breaks in two, and everything under it is struck. The halves burn out; the night comes back.
        const at = this.ground(new Vector3(aim.x, aim.y, aim.z), 3);
        const moon = new FallingMoon(MOONFALL.size);
        moon.group.position.set(at.x, at.y + MOONFALL.high, at.z);
        h.scene.add(moon.group);
        const rain: Array<{ m: Object3D; from: Vector3; to: Vector3; u: number }> = [];
        let t = 0, n = 0, next = 0.2, broken = false;
        const drop = (m: Object3D) => { m.removeFromParent(); disposeMeteor(m); };
        const gone = () => { moon.dispose(); for (const r of rain) drop(r.m); rain.length = 0; this.standing.delete(gone); };
        this.standing.add(gone);
        // He turns to it as he thrusts: his own body, so it ends with his turn (a hero switch, a fall).
        let turnIn = MOONFALL.fall;
        const turn = (dt: number) => {
          turnIn -= dt;
          if (turnIn > 0) return false;
          c.yaw = Math.atan2(at.z - c.pos.z, at.x - c.pos.x);
          return true;
        };
        this.tasks.push(turn);
        this.own.add(turn);
        this.tasks.push((dt) => {
          t += dt;
          if (!broken) {
            const u = Math.min(1, t / MOONFALL.fall);
            moon.group.position.y = at.y + MOONFALL.high + (MOONFALL.low - MOONFALL.high) * u * u;
            moon.group.rotation.y += dt * 0.25;
            moon.crack(u * 0.3);
            // The rain: each meteor on a spiral round the moon's foot, streaking down at a slant in 0.45 s.
            while (t >= next && next < MOONFALL.fall - 0.3) {
              const a = n * 2.4, r = MOONFALL.radius * (n === 0 ? 0.1 : 0.25 + 0.65 * ((n * 0.618) % 1));
              const to = this.ground(new Vector3(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r), 4);
              const from = new Vector3(to.x - Math.cos(a) * 6, to.y + 26, to.z - Math.sin(a) * 6);
              const m = meteorHead();
              m.position.copy(from);
              h.scene.add(m);
              rain.push({ m, from, to, u: 0 });
              n++; next += MOONFALL.every;
            }
            for (let i = rain.length - 1; i >= 0; i--) {
              const r = rain[i];
              r.u += dt / 0.45;
              r.m.position.lerpVectors(r.from, r.to, Math.min(1, r.u));
              if (r.u < 1) continue;
              drop(r.m);
              rain.splice(i, 1);
              k.boom(r.to, s.color, 1.6, 0.12);
              this.hitAt(r.to, 1.8, s.mult * 0.2, 2, new Set());
              h.dig(r.to.x, r.to.z, 0.5, 0.05);
            }
            if (t < MOONFALL.fall) return false;
            // The thrust (he has turned to it: `turn`): the flash; it splits.
            broken = true;
            for (const r of rain) drop(r.m);
            rain.length = 0;
            moon.crack(1);
            k.boom(moon.group.position, 0xffffff, MOONFALL.size * 1.4, 0);
            h.fx.sparks(new Vector3(c.pos.x, c.pos.y + 2.2, c.pos.z), UP, 2, 0xffffff, 1.6, 1);
            for (const e of this.hitAt(at, MOONFALL.radius, s.mult, 8, new Set())) if (e.alive && this.canToss(e)) e.leap(0.8, 2.6);
            k.quake(at, MOONFALL.radius, 1);
            h.smash(at.x, at.y + 0.5, at.z, 3, 'skill');
            h.smoke?.(at, 3, 0xff5a2a, 3);
            h.shake(1);
            h.audio.spell('rumble');
            return false;
          }
          const u = (t - MOONFALL.fall) / MOONFALL.after;
          moon.split(u);
          if (u < 1) return false;
          gone();
          return true;
        });
        h.audio.spell('charge');
        break;
      }
      case 'whirlwind': {
        // (DfqmKWQt6sl 36 s) He spins inside a whirlwind of white wind: nothing touches him while it turns, shots
        // flying at him are thrown back, and those on him are blown off.
        h.ward?.(WIND.spin + 0.1);
        let t = 0, tick = 0, wisp = 0;
        const struck = new Map<Enemy, number>();
        const spin: Task = (dt) => {
          t += dt;
          const at = _v.set(c.pos.x, c.pos.y + 1, c.pos.z);
          h.deflect?.(at, WIND.deflect);
          c.yaw += dt * 14;
          if ((tick -= dt) <= 0) {
            tick = 0.25;
            for (const e of h.enemies.slice()) {
              if (!e.alive || !h.reachable(e, s.radius, _w.set(c.pos.x, c.pos.y, c.pos.z))) continue;
              const dx = e.pos.x - c.pos.x, dz = e.pos.z - c.pos.z, d = Math.hypot(dx, dz);
              if (t - (struck.get(e) ?? -1) >= 0.5) { struck.set(e, t); h.hit(e, s.mult, 2, 0.03, new Vector3(e.pos.x, e.pos.y + 0.8, e.pos.z)); }
              if (e.alive && !e.def.boss && d > 1e-3) e.shove((dx / d) * 1.1, (dz / d) * 1.1);
            }
          }
          if ((wisp -= dt) <= 0) {
            // Three strands of wind coiling up round him, each turned a little on from the last.
            wisp = 0.1;
            for (let j = 0; j < 3; j++) {
              const pts: Vector3[] = [];
              for (let i = 0; i <= 8; i++) {
                const a = t * 9 + j * 2.1 + i * 0.55, r = 0.9 + i * 0.09;
                pts.push(new Vector3(c.pos.x + Math.cos(a) * r, c.pos.y + 0.1 + i * 0.3, c.pos.z + Math.sin(a) * r));
              }
              k.water.ribbon(pts, { width: 0.22, life: 0.32, color: WIND_WHITE });
            }
            h.fx.dust(_v.set(c.pos.x, c.pos.y, c.pos.z), 0.4);
          }
          return t >= WIND.spin;
        };
        this.tasks.push(spin);
        this.own.add(spin);
        h.audio.spell('whoosh');
        break;
      }
      case 'wind-dash': {
        // (DfqmKWQt6sl) A dash on the wind toward the crosshair: untouchable while it carries him, cutting through
        // what it passes, white swirls left in the air behind.
        c.dashDir = { x: way.x, z: way.z };
        c.dashLeft = WIND.dashTime;
        c.dashSpeedNow = WIND.dash / WIND.dashTime;
        c.dashPlant = true;
        h.ward?.(WIND.dashTime + 0.15);
        const once = new Set<Enemy>();
        this.run(me, way, WIND.dash, WIND.dash / WIND.dashTime, 0.6, (at) => {
          for (const e of this.hitAt(at, s.radius, s.mult, 3, once)) {
            const sx = (e.pos.x - at.x) * side.x + (e.pos.z - at.z) * side.z >= 0 ? 1 : -1;
            if (e.alive) e.shove(side.x * sx * 1.5, side.z * sx * 1.5);
          }
        });
        for (const j of [-1, 1]) {
          const pts: Vector3[] = [];
          for (let i = 0; i <= 10; i++) {
            const d = (i / 10) * WIND.dash, a = i * 1.1 + (j > 0 ? Math.PI : 0);
            pts.push(new Vector3(me.x + way.x * d + side.x * Math.cos(a) * 0.6, me.y + 1 + Math.sin(a) * 0.6, me.z + way.z * d + side.z * Math.cos(a) * 0.6));
          }
          k.water.ribbon(pts, { width: 0.3, life: 0.7, grow: 0.4, color: WIND_WHITE });
        }
        h.fx.dust(me, 0.8);
        h.audio.spell('whoosh');
        break;
      }
      case 'ice-surf': {
        // (DfwNbybgw7w) A ribbon of ice grows under his feet and he rides it (player/IceSurf: the game drives it).
        h.surf?.();
        h.fx.sparks(me, UP, 18, s.color, 4, 1);
        h.audio.spell('frost');
        break;
      }
    }
  }

  /** A shot the moves threw lands (Fire Fist). */
  land(s: SpellDef, at: Vector3): void {
    if (s.id === 'fire-fist') {
      this.k.blast(at, s.radius, s.mult, 10, 0.12);
      this.k.boom(at, s.color, s.radius, 0.5);
      this.h.smash(at.x, at.y + 0.8, at.z, 1.6, 'skill');
    }
  }
}
