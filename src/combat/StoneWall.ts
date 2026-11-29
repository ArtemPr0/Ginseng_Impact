/**
 * Sir Aldric's Stone Wall (v12, 2026-11-16, from the Flowbound clips the user sent): a wall of stone blocks pulled up
 * out of the ground across his line of sight, row by row from the middle out, solid to walk and shoot into. Cast again
 * while it stands and he kicks it apart: every block flies off along his facing as a heavy projectile. Left alone it
 * crumbles after STAND seconds. Earthsplitter uses the same blocks as a ring of slabs jutting up round its crater.
 *
 * The blocks are cut (world/SolidFracture's block mode) from the earth spikes' Meshy rock (v13: never the dry-stone
 * wall's bricks): copies of it stacked three high and two wide, each cut into blocks once and reused. Drawn in one batch
 * (render/ChunkBatch), hidden while it stands (the spikes show), handed to the debris sim and shown only when kicked.
 */
import { Color, Quaternion, Vector3, type Material, type Object3D } from 'three';
import { ChunkBatch } from '../render/ChunkBatch';
import { breakMaterial } from '../render/BreakMaterial';
import { fractureNow, type ObjectChunk } from '../world/FractureObject';
import type { DebrisSim, Piece } from '../world/Debris';

/** Seconds it stands before it crumbles by itself. */
export const STAND = 10;
/** The wall: copies of the model across and up. */
const ACROSS = 2;
const ROWS = 3;
const WIDTH = 6;
const RISE = 0.45;
/** Thrown: it rips up out of the ground this high over this long, then flies (m/s across the ground; its fall, m/s²). */
const LIFT_H = 1.1;
const LIFT_T = 0.22;
const HURL_SPEED = 26;
const HURL_G = 20;
/** It tips forward this fast in flight (rad/s): a slab falling onto what it was thrown at. */
const HURL_TIP = 0.75;

/** The model cut into blocks, in its own frame, with its size. */
export interface WallSource {
  chunks: ObjectChunk[];
  /** Its length (along x), height and lowest point, model units. */
  length: number;
  height: number;
  floor: number;
}

const sources = new WeakMap<Object3D, WallSource>();
/** The model's own texture is warm brick-red; at spell size it is cooled to night stone (cached per material). */
const COOL = new Color(0x8a93a8);
const cooled = new WeakMap<Material, Material>();
function cool(m: Material): Material {
  let c = cooled.get(m);
  if (!c) {
    c = m.clone();
    const col = (c as Material & { color?: Color }).color;
    if (col) col.multiply(COOL);
    cooled.set(m, c);
  }
  return c;
}

/** Cuts the wall model into about a dozen stone blocks (once per model). */
export function wallSource(root: Object3D): WallSource | null {
  const hit = sources.get(root);
  if (hit) return hit;
  const f = fractureNow(root, 12, 7, 0.1, 'stone');
  if (!f.chunks.length) return null;
  // Its size and floor from the blocks themselves, in the model's own frame (the frame they were cut in: a model
  // that is also placed in the world has a world box that is somewhere else and scaled).
  const lo = new Vector3(Infinity, Infinity, Infinity), hi = new Vector3(-Infinity, -Infinity, -Infinity);
  const corner = new Vector3();
  for (const c of f.chunks) for (let k = 0; k < 8; k++) {
    corner.set(k & 1 ? c.half.x : -c.half.x, k & 2 ? c.half.y : -c.half.y, k & 4 ? c.half.z : -c.half.z).applyQuaternion(c.q).add(c.pivot);
    lo.min(corner); hi.max(corner);
  }
  const s: WallSource = { chunks: f.chunks, length: hi.x - lo.x, height: hi.y - lo.y, floor: lo.y };
  sources.set(root, s);
  return s;
}

/** A thrown wall in the air: rigid, every block at its offset from the middle. */
interface Flight {
  from: Vector3; c: Vector3; v0: Vector3; v: Vector3; t: number;
  dir: { x: number; z: number }; axis: Vector3;
  offs: Vector3[]; q0: Quaternion[];
  groundAt: (x: number, z: number, y: number) => number;
}

const _fq = new Quaternion();
const _fp = new Vector3();

interface Block { proxy: Object3D; x: number; y: number; z: number; ty: number; delay: number; half: { x: number; y: number; z: number }; piece: Piece | null }

export class StoneWall {
  readonly batch: ChunkBatch;
  readonly blocks: Block[] = [];
  /** Seconds since it was raised. */
  t = 0;
  /** Standing (solid, kickable). */
  up = true;
  /** Seconds since it was kicked or crumbled. */
  gone = 0;
  private readonly dir: { x: number; z: number };
  private removers: Array<() => void> = [];
  private readonly hit = new Set<unknown>();
  private readonly rise: number;
  private flight: Flight | null = null;
  /** Where a thrown wall struck (set as it hits; SpellCast shatters it there). */
  struck: Vector3 | null = null;
  /** What it struck: the ground, a mob, or something solid that stops it dead. */
  struckWhat: 'ground' | 'body' | 'solid' = 'ground';
  /** Struck and shattered into the sim. */
  shattered = false;
  /** Its height and half its thickness (m), for what it strikes in flight. */
  private readonly tall: number;
  private readonly thick: number;
  /** Where it stands (its middle at the foot), and whether it is Earthsplitter's ring of slabs (no wall to stop shots). */
  private readonly base: Vector3;
  private readonly isRing: boolean;

  /**
   * A wall across `yaw` at `at`; or, with `ring`, Earthsplitter's slabs: `ring.count` blocks jutting up round `at`
   * `ring.r` metres out, tilted outward.
   */
  constructor(src: WallSource, at: Vector3, yaw: number, groundAt: (x: number, z: number) => number,
    solid?: (x: number, z: number, r: number, top: number) => () => void, ring?: { r: number; count: number }) {
    this.dir = { x: Math.cos(yaw), z: Math.sin(yaw) };
    this.base = at.clone();
    this.isRing = !!ring;
    this.rise = ring ? 0.16 : RISE;
    const side = { x: -this.dir.z, z: this.dir.x };
    const UP = new Vector3(0, 1, 0);
    const picked: Array<{ c: ObjectChunk; s: number; pos: Vector3; q: Quaternion; delay: number }> = [];
    // It comes up out of the ground at the aim, never off the top of something small standing there (a stump or a
    // fence post's collider read as ground lifted a whole wall a metre into the air, 2026-11-16).
    const floorAt = (x: number, z: number) => Math.min(groundAt(x, z), at.y + 0.25);
    if (ring) {
      // Slabs: blocks of the wall, big, standing on end round the crater and leaning out.
      const s = 2.2 / Math.max(1e-3, src.height);
      for (let i = 0; i < ring.count; i++) {
        const c = src.chunks[Math.floor(Math.random() * src.chunks.length)];
        const a = (i / ring.count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const r = ring.r * (0.85 + Math.random() * 0.3);
        const x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r;
        const q = new Quaternion().setFromAxisAngle(UP, Math.PI / 2 - a)
          .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.5 + Math.random() * 0.35));
        picked.push({ c, s, pos: new Vector3(x, floorAt(x, z) + Math.max(c.half.x, c.half.y, c.half.z) * s * 0.55, z), q, delay: Math.random() * 0.06 });
      }
    } else {
      // The wall: the model's copies, its length fitted to half the wall, three rows high; every other row turned
      // round so no two rows match.
      const s = WIDTH / ACROSS / Math.max(1e-3, src.length);
      const face = new Quaternion().setFromAxisAngle(UP, -yaw + Math.PI / 2);
      for (let row = 0; row < ROWS; row++) {
        const turn = row % 2 ? new Quaternion().setFromAxisAngle(UP, Math.PI) : new Quaternion();
        for (let k = 0; k < ACROSS; k++) {
          const along = (k - (ACROSS - 1) / 2) * (WIDTH / ACROSS);
          const ox = at.x + side.x * along, oz = at.z + side.z * along;
          const ground = floorAt(ox, oz);
          const qc = face.clone().multiply(turn);
          for (const c of src.chunks) {
            const p = c.pivot.clone().setY(c.pivot.y - src.floor + row * src.height).multiplyScalar(s).applyQuaternion(qc);
            const mid = Math.abs(along + p.x * side.x + p.z * side.z) / (WIDTH / 2);
            picked.push({ c, s, pos: new Vector3(ox + p.x, ground + p.y, oz + p.z), q: qc.clone().multiply(c.q), delay: mid * 0.15 + row * 0.08 });
          }
        }
      }
    }
    this.batch = new ChunkBatch(picked.map((p) => p.c), breakMaterial('stone') as Material, cool);
    this.batch.group.name = ring ? 'stone-slabs' : 'stone-wall';
    const height = src.height * (WIDTH / ACROSS / Math.max(1e-3, src.length)) * ROWS;
    this.tall = height;
    let th = 0;
    for (const p of picked) th = Math.max(th, Math.abs((p.pos.x - at.x) * this.dir.x + (p.pos.z - at.z) * this.dir.z) + 0.3);
    this.thick = Math.min(1.5, th);
    picked.forEach((p, i) => {
      const proxy = this.batch.proxies[i];
      const sink = (ring ? 2.4 : height) + 0.4;
      // Slabs: the chunk's own box turned (its q) under the slab's lean.
      const q = ring ? p.q.clone().multiply(p.c.q) : p.q;
      proxy.position.set(p.pos.x, p.pos.y - sink, p.pos.z);
      proxy.quaternion.copy(q);
      proxy.scale.setScalar(p.s);
      proxy.userData.scale = p.s;
      this.blocks.push({
        proxy, x: p.pos.x, y: p.pos.y - sink, z: p.pos.z, ty: p.pos.y, delay: p.delay,
        half: { x: p.c.half.x * p.s, y: p.c.half.y * p.s, z: p.c.half.z * p.s }, piece: null,
      });
    });
    this.batch.update();
    // Solid along its length.
    if (solid && !ring) {
      for (let s = -WIDTH / 2 + 0.5; s <= WIDTH / 2 - 0.5; s += 1) {
        const x = at.x + side.x * s, z = at.z + side.z * s;
        this.removers.push(solid(x, z, 0.55, floorAt(x, z) + height));
      }
    }
  }

  update(dt: number): void {
    this.t += dt;
    if (this.flight) { this.fly(this.flight, dt); this.batch.update(); return; }
    if (this.up) {
      for (const b of this.blocks) {
        const k = Math.max(0, Math.min(1, (this.t - b.delay) / this.rise));
        // Out of the ground fast, a small overshoot, settles.
        const e = 1 - (1 - k) ** 3 + Math.sin(k * Math.PI) * 0.04;
        b.proxy.position.y = b.y + (b.ty - b.y) * e;
      }
    } else {
      this.gone += dt;
      // Rubble left lying fades after a while.
      if (this.gone > 8) for (const b of this.blocks) b.proxy.scale.setScalar((b.proxy.userData.scale as number) * Math.max(0, 1 - (this.gone - 8) / 1.5));
    }
    this.batch.update();
  }

  /** Every block flies off along `yaw` (his facing as he kicks; the raise's by default) at `speed` m/s, spinning. */
  kick(sim: DebrisSim, speed = 16, yaw?: number): void {
    if (!this.up) return;
    this.release();
    const dx = yaw === undefined ? this.dir.x : Math.cos(yaw), dz = yaw === undefined ? this.dir.z : Math.sin(yaw);
    for (const b of this.blocks) {
      const k = speed * (0.85 + Math.random() * 0.3);
      const up = 1.5 + Math.random() * 2.5;
      b.piece = this.add(sim, b, dx * k + (Math.random() - 0.5) * 2, up, dz * k + (Math.random() - 0.5) * 2, 6);
    }
  }

  /**
   * Thrown (playtest 2026-11-18: "throw that wall into the snail"): it rips up out of the ground and flies whole, on an
   * arc, at `to` (its middle at body height over it), tipping forward as it comes down. It strikes the first thing in
   * its way: the ground or anything solid (`groundAt` over any of its blocks' feet), or a mob (SpellCast, `touches`).
   * Then `struck` is set and SpellCast shatters it there.
   */
  hurl(to: Vector3, groundAt: (x: number, z: number, y: number) => number): void {
    if (!this.up) return;
    this.release();
    const c = new Vector3();
    for (const b of this.blocks) c.add(b.proxy.position);
    c.divideScalar(Math.max(1, this.blocks.length));
    const from = c.clone().add(_fp.set(0, LIFT_H, 0));
    let dx = to.x - from.x, dz = to.z - from.z;
    const D = Math.hypot(dx, dz);
    if (D < 0.5) { dx = this.dir.x; dz = this.dir.z; } else { dx /= D; dz /= D; }
    const ft = Math.max(0.3, D / HURL_SPEED);
    const ty = to.y + 1.6;
    const v0 = new Vector3(dx * D / ft, (ty - from.y) / ft + 0.5 * HURL_G * ft, dz * D / ft);
    this.flight = {
      from, c: c.clone(), v0, v: v0.clone(), t: 0, dir: { x: dx, z: dz },
      // Tipping forward: the top toward where it flies (about up × its way).
      axis: new Vector3(0, 1, 0).cross(_fp.set(dx, 0, dz)).normalize(),
      offs: this.blocks.map((b) => b.proxy.position.clone().sub(c)),
      q0: this.blocks.map((b) => b.proxy.quaternion.clone()),
      groundAt,
    };
  }

  /** A thrown wall still in the air (not yet struck anything). */
  get flying(): boolean { return !!this.flight && !this.struck; }

  /**
   * Is (x, y, z) at the standing wall: within `r` of its faces, along its length, under its top? (A shot that ends
   * there was stopped by it: the playtest of 2026-11-28, "show that the wall protected us".)
   */
  /** Every block has come up out of the ground. */
  get risen(): boolean {
    return this.blocks.every((b) => this.t >= b.delay + this.rise);
  }

  shields(x: number, y: number, z: number, r = 0.8): boolean {
    // (Not while it is still coming up out of the ground: review 2026-11-29.)
    if (!this.up || this.isRing || !this.risen) return false;
    const ox = x - this.base.x, oz = z - this.base.z;
    const along = ox * this.dir.x + oz * this.dir.z, across = -ox * this.dir.z + oz * this.dir.x;
    return Math.abs(along) < this.thick + r && Math.abs(across) < WIDTH / 2 + r && y > this.base.y - 0.5 && y < this.base.y + this.tall + r;
  }

  /** Does the flying wall touch a body standing at (x, y, z), `r` round and `h` tall? */
  touches(x: number, y: number, z: number, r: number, h: number): boolean {
    const f = this.flight;
    if (!f || this.struck) return false;
    const ox = x - f.c.x, oz = z - f.c.z;
    const along = ox * f.dir.x + oz * f.dir.z, across = -ox * f.dir.z + oz * f.dir.x;
    return Math.abs(along) < this.thick + r && Math.abs(across) < WIDTH / 2 + r && y < f.c.y + this.tall / 2 && y + h > f.c.y - this.tall / 2;
  }

  /** It strikes something at `at` (a mob SpellCast found in its way). */
  strikeAt(at: Vector3, what: 'body' | 'solid' = 'body'): void {
    if (!this.flight || this.struck) return;
    this.struck = at.clone();
    this.struckWhat = what;
  }

  /**
   * It shatters where it struck: every block flies on with what is left of the throw (a body hardly slows it, ground
   * skids it on, a solid stops it dead and the stones drop back off it), spraying out of the point of impact.
   */
  shatter(sim: DebrisSim): void {
    const f = this.flight;
    if (!f || !this.struck) return;
    this.shattered = true;
    const at = this.struck;
    const carry = this.struckWhat === 'solid' ? -0.12 : this.struckWhat === 'body' ? 0.2 : 0.22;
    for (const b of this.blocks) {
      const p = b.proxy.position;
      let ox = p.x - at.x, oy = p.y - at.y, oz = p.z - at.z;
      const l = Math.hypot(ox, oy, oz) || 1;
      ox /= l; oy /= l; oz /= l;
      const burst = 2 + Math.random() * 3;
      b.piece = this.add(sim, b,
        f.v.x * carry + ox * burst + (Math.random() - 0.5), Math.max(0, f.v.y * 0.1) + Math.max(0, oy) * burst + 1 + Math.random() * 2.5, f.v.z * carry + oz * burst + (Math.random() - 0.5), 7);
    }
    this.flight = null;
    this.gone = 0;
  }

  private fly(f: Flight, dt: number): void {
    if (this.struck) return;
    f.t += dt;
    const c = f.c;
    let angle = 0;
    if (f.t < LIFT_T) {
      // Ripped up out of the ground, shuddering.
      const k = f.t / LIFT_T;
      c.set(f.from.x + (Math.random() - 0.5) * 0.08, f.from.y - LIFT_H * (1 - k) * (1 - k), f.from.z + (Math.random() - 0.5) * 0.08);
      f.v.set(0, 0, 0);
    } else {
      const tau = f.t - LIFT_T;
      c.set(f.from.x + f.v0.x * tau, f.from.y + f.v0.y * tau - 0.5 * HURL_G * tau * tau, f.from.z + f.v0.z * tau);
      f.v.set(f.v0.x, f.v0.y - HURL_G * tau, f.v0.z);
      angle = HURL_TIP * tau;
    }
    _fq.setFromAxisAngle(f.axis, angle);
    for (let i = 0; i < this.blocks.length; i++) {
      const b = this.blocks[i];
      b.proxy.position.copy(_fp.copy(f.offs[i]).applyQuaternion(_fq).add(c));
      b.proxy.quaternion.copy(_fq).multiply(f.q0[i]);
    }
    if (f.t < LIFT_T) return;
    // The first block whose foot meets the ground or something solid: it strikes there.
    let hit: Block | null = null, what: 'ground' | 'solid' = 'ground', low = Infinity;
    for (const b of this.blocks) {
      const p = b.proxy.position;
      const foot = p.y - Math.max(b.half.x, b.half.y, b.half.z) * 0.6;
      const g = f.groundAt(p.x, p.z, p.y + 2);
      if (g < foot) continue;
      if (foot < low) { low = foot; hit = b; what = g - foot > 1.2 ? 'solid' : 'ground'; }
    }
    if (hit) { this.struck = hit.proxy.position.clone(); this.struckWhat = what; }
    else if (f.t > 4) { this.struck = c.clone(); this.struckWhat = 'ground'; }
  }

  /** It crumbles where it stands. */
  crumble(sim: DebrisSim): void {
    if (!this.up) return;
    this.release();
    for (const b of this.blocks) b.piece = this.add(sim, b, (Math.random() - 0.5) * 1.5, 0, (Math.random() - 0.5) * 1.5, 1.5);
  }

  /** Kicked or shattered blocks still flying fast, for their hits. */
  *loose(): Generator<Piece> {
    for (const b of this.blocks) if (b.piece && !b.piece.dead && Math.hypot(b.piece.vx, b.piece.vz) > 4) yield b.piece;
  }

  /** True the first time `e` is struck by this wall. */
  strike(e: unknown): boolean {
    if (this.hit.has(e)) return false;
    this.hit.add(e);
    return true;
  }

  /** Done: everything faded. */
  get finished(): boolean { return !this.up && !this.flight && this.gone > 9.5; }

  dispose(sim: DebrisSim): void {
    this.release();
    for (const b of this.blocks) if (b.piece) sim.remove(b.piece);
    this.batch.dispose();
  }

  private release(): void {
    this.up = false;
    for (const r of this.removers) r();
    this.removers = [];
  }

  private add(sim: DebrisSim, b: Block, vx: number, vy: number, vz: number, spin: number): Piece {
    const q = b.proxy.quaternion;
    return sim.add({
      x: b.proxy.position.x, y: b.proxy.position.y, z: b.proxy.position.z, r: Math.hypot(b.half.x, b.half.y, b.half.z), box: b.half,
      q: { x: q.x, y: q.y, z: q.z, w: q.w },
      vx, vy, vz, wx: (Math.random() - 0.5) * spin, wy: (Math.random() - 0.5) * spin, wz: (Math.random() - 0.5) * spin,
      obj: b.proxy, density: 2300, restitution: 0.15, friction: 0.7,
    });
  }
}
