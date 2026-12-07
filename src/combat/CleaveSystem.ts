/**
 * Cleave in the game (the reel DgPicT6vX8W; the user's call of 2026-12-07: every hero has it, on V). V stops time: the
 * world drains pale, a ring of clock runes turns round the crosshair and the mouse moves a cursor instead of the
 * camera. Press and drag the left button to draw a line across the screen; let go and a gold stroke runs along it,
 * and everything it crosses within reach is cut clean in two along the plane through the eye and that line: a house
 * or a statue keeps its lower part (its collider cut down to it) while the part above slides off along the cut and
 * falls; a mob loses what the cut crosses and falls. Then time runs again. V again, right click or Esc lets it go.
 * Offline the world stops; in a session it runs on (the others' worlds do not stop) and the cut is sent to them.
 */
import {
  Box3, DoubleSide, Group, Matrix4, Mesh, Plane, Quaternion, Vector2, Vector3,
  type BufferGeometry, type Material, type Object3D, type PerspectiveCamera, type Scene,
} from 'three';
import { Cooldown } from './Combat';
import { cutGrid, cutSide, screenLinePlane, splitGeometry } from './Cleave';
import type { Enemy } from './Enemy';
import { gridOf, type Breakable, type Breakables } from '../world/Breakables';
import type { Footprint } from '../world/Colliders';

/** Seconds between casts. */
export const CLEAVE_COOLDOWN = 20;
/** How far the cut reaches from the hero (m). */
export const CLEAVE_REACH = 45;
/** How long time may stand still before the stroke is let go of by itself (s, real time). */
export const CLEAVE_HOLD = 8;
/** The stroke's run along the line (s, real time). */
const STROKE = 0.28;
/** A line shorter than this (of the screen's height) cuts nothing. */
const MIN_LINE = 0.08;

export interface CleaveDeps {
  camera: PerspectiveCamera;
  scene: Scene;
  input: { mouseDown(button: number): boolean; isDown(code: string): boolean; takeMouseDelta(): { dx: number; dy: number }; readonly locked: boolean };
  breakables: Breakables;
  heights: { heightAt(x: number, z: number, y?: number): number; add(...f: Footprint[]): void; remove(...f: Footprint[]): void };
  enemies: () => readonly Enemy[];
  hero: () => { x: number; y: number; z: number };
  /** One clean stroke through a mob (CombatSystem.cleaveHit). */
  hit: (e: Enemy, at: Vector3, kb: { x: number; z: number }) => void;
  /** In a session: the cut goes to the others (Multiplayer.breakAt with a 'cleave:' kind). */
  send?: (code: string, at: Vector3) => void;
  /** Dust and a thud where a cut-off part lands (Breakables.onLand). */
  land?: (x: number, y: number, z: number, size: number) => void;
  sound?: { freeze?: () => void; slash?: () => void };
  shake?: (n: number) => void;
  /** It is over (cut or let go): the presses made while it was out are dropped. */
  onEnd?: () => void;
}

/** Everything cut off one breakable (however many cuts): each mesh's own geometry and material, to put back. */
interface Cut {
  b: Breakable;
  meshes: Array<{ mesh: Mesh; geometry: BufferGeometry; material: Material | Material[]; visible: boolean }>;
  /** The kept parts made by the cuts and the two-sided materials: freed when it is whole again. */
  made: Array<BufferGeometry | Material>;
  at: number;
}

interface Falling {
  group: Group;
  v: Vector3;
  /** Spin axis (world) and rate. */
  axis: Vector3; w: number;
  /** Slides along the cut until it is clear of what it stood on: (cx, cz) and how far out that is (m). */
  cx: number; cz: number; clear: number;
  sliding: boolean;
  slope: Vector3; accel: number;
  /** Reach below its middle (m), across (m). */
  down: number; across: number;
  t: number;
  landed: boolean;
  foot: Footprint | null;
  restT: number;
}

const _m = new Matrix4(), _box = new Box3(), _v = new Vector3(), _q = new Quaternion();

export class CleaveSystem {
  readonly cooldown = new Cooldown(CLEAVE_COOLDOWN);
  /** Time stands still (main.ts pauses the game while this is true offline). */
  active = false;
  private held = 0;
  private cursor = new Vector2();
  private from: Vector2 | null = null;
  private to = new Vector2();
  private stroke = -1;
  private wasV = false;
  private wasL = false;
  private now = 0;
  private spin = 0;
  private overlay: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private readonly cuts: Cut[] = [];
  private readonly falling: Falling[] = [];
  private serial = 0;

  constructor(private readonly d: CleaveDeps) {}

  /** The screen layer the clock and the line are drawn on (made on first use; none outside a page). */
  private show(on: boolean): void {
    if (!this.overlay && on && typeof document !== 'undefined') {
      this.overlay = document.createElement('canvas');
      this.overlay.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:5';
      document.body.appendChild(this.overlay);
      this.ctx = this.overlay.getContext('2d');
    }
    if (this.overlay) this.overlay.style.display = on ? 'block' : 'none';
  }

  /** V pressed in play: time stops (false while it cools down or is already out). */
  begin(): boolean {
    if (this.active || this.stroke >= 0 || !this.cooldown.ready) return false;
    this.active = true;
    this.held = 0;
    this.from = null;
    this.cursor.set(0, 0);
    this.wasV = true;
    this.wasL = this.d.input.mouseDown(0);
    this.d.input.takeMouseDelta();
    this.show(true);
    this.d.sound?.freeze?.();
    return true;
  }

  /** Lets it go without cutting (no cooldown spent). */
  cancel(): void {
    if (this.active) this.d.onEnd?.();
    this.active = false;
    this.from = null;
    this.stroke = -1;
    this.show(false);
  }

  /** Every frame, on real time (it runs while the game is paused). */
  frame(dt: number): void {
    this.now += dt;
    this.cooldown.update(dt);
    this.spin += dt;
    if (this.active) this.aim(dt);
    else if (this.stroke >= 0) {
      this.stroke += dt;
      if (this.stroke >= STROKE) { this.stroke = -1; this.show(false); }
    }
    if (this.active || this.stroke >= 0) this.draw();
    this.fall(dt);
    this.restore();
  }

  private aim(dt: number): void {
    const inp = this.d.input;
    this.held += dt;
    const v = inp.isDown('KeyV');
    if (!inp.locked || inp.mouseDown(2) || (v && !this.wasV)) { this.cancel(); return; }
    this.wasV = v;
    const { dx, dy } = inp.takeMouseDelta();
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    this.cursor.x = Math.max(-1, Math.min(1, this.cursor.x + (dx * 2) / w));
    this.cursor.y = Math.max(-1, Math.min(1, this.cursor.y - (dy * 2) / h));
    const l = inp.mouseDown(0);
    if (l && !this.wasL) this.from = this.cursor.clone();
    if (l && this.from) this.to.copy(this.cursor);
    if (!l && this.wasL && this.from) { this.release(); return; }
    this.wasL = l;
    if (this.held >= CLEAVE_HOLD) { if (this.from) this.release(); else this.cancel(); }
  }

  private release(): void {
    const a = this.from!, b = this.to.clone();
    this.d.onEnd?.();
    this.active = false;
    this.from = null;
    const aspect = innerWidth / Math.max(1, innerHeight);
    if (Math.hypot((b.x - a.x) * aspect, b.y - a.y) / 2 < MIN_LINE) { this.cancel(); return; }
    this.cooldown.use();
    this.stroke = 0;
    this.lineA.copy(a); this.lineB.copy(b);
    this.d.sound?.slash?.();
    this.d.shake?.(0.5);
    this.cutAlong(a, b);
  }

  private readonly lineA = new Vector2();
  private readonly lineB = new Vector2();

  /** The cut through the eye and the screen line a–b: what it crosses within reach comes apart. */
  cutAlong(a: Vector2, b: Vector2): { buildings: number; mobs: number } {
    const cam = this.d.camera;
    cam.updateMatrixWorld();
    const plane = screenLinePlane(cam, a, b);
    const hero = this.d.hero();
    const heroV = new Vector3(hero.x, hero.y, hero.z);
    const gone = cutSide(plane, heroV);
    const keys: string[] = [];
    let buildings = 0, mobs = 0;
    for (const br of this.d.breakables.near(hero.x, hero.z, CLEAVE_REACH)) {
      if (br.state !== 'intact' || br.target.hide || !br.target.object.visible) continue;
      _box.setFromObject(br.target.object);
      if (_box.isEmpty() || !plane.intersectsBox(_box) || !boxOnLine(_box, cam, a, b)) continue;
      if (this.cutBuilding(br, plane, gone)) { buildings++; keys.push(this.d.breakables.keyOf(br)); }
    }
    for (const e of this.d.enemies()) {
      if (!e.alive || Math.hypot(e.pos.x - hero.x, e.pos.z - hero.z) > CLEAVE_REACH) continue;
      _box.setFromObject(e.object);
      const top = _box.isEmpty() ? e.pos.y + 1.8 : Math.max(e.pos.y + 0.5, _box.max.y);
      const foot = new Vector3(e.pos.x, e.pos.y, e.pos.z), head = new Vector3(e.pos.x, top, e.pos.z);
      const df = plane.distanceToPoint(foot), dh = plane.distanceToPoint(head);
      if (Math.sign(df) === Math.sign(dh)) continue;
      const at = foot.clone().lerp(head, df / (df - dh));
      if (!pointOnLine(at, cam, a, b, 0.1)) continue;
      const kx = e.pos.x - hero.x, kz = e.pos.z - hero.z, kl = Math.hypot(kx, kz) || 1;
      this.d.hit(e, at, { x: kx / kl, z: kz / kl });
      mobs++;
    }
    if (keys.length && this.d.send) this.d.send(encode(plane, gone, keys, heroV), heroV);
    return { buildings, mobs };
  }

  /** Another player's cut (their screen chose what it crosses). */
  remote(code: string): void {
    const m = decode(code);
    if (!m) return;
    for (const key of m.keys) {
      const br = this.d.breakables.find(key);
      if (br && br.state === 'intact') this.cutBuilding(br, m.plane, m.gone, m.from);
    }
  }

  /**
   * Cuts one standing thing in two along `plane`; `gone` points to the part that comes off, `from` is where the caster
   * stood (a level cut slides off away from them, on every screen).
   */
  cutBuilding(br: Breakable, plane: Plane, gone: Vector3, from: { x: number; z: number } = this.d.hero()): boolean {
    const root = br.target.object;
    root.updateMatrixWorld(true);
    const meshes: Mesh[] = [];
    root.traverse((o: Object3D) => { const m = o as Mesh; if (m.isMesh && m.visible && !(m as { isSkinnedMesh?: boolean }).isSkinnedMesh && !(m as { isInstancedMesh?: boolean }).isInstancedMesh) meshes.push(m); });
    if (!meshes.length) return false;
    const parts: Array<{ mesh: Mesh; keep: BufferGeometry | null; off: BufferGeometry | null }> = [];
    for (const mesh of meshes) {
      const local = plane.clone().applyMatrix4(_m.copy(mesh.matrixWorld).invert());
      const { front, back } = splitGeometry(mesh.geometry, local);
      const frontGone = plane.normal.dot(gone) > 0;
      parts.push({ mesh, keep: frontGone ? back : front, off: frontGone ? front : back });
    }
    if (!parts.some((p) => p.off) || !parts.some((p) => p.keep)) return false;
    // The part that comes off: its own group in the world, its meshes where they were.
    const offBox = new Box3();
    const group = new Group();
    group.name = 'cleaved:' + br.target.id;
    for (const p of parts) if (p.off) { p.off.computeBoundingBox(); offBox.union(p.off.boundingBox!.clone().applyMatrix4(p.mesh.matrixWorld)); }
    const pivot = offBox.getCenter(new Vector3());
    group.position.copy(pivot);
    const inv = new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z);
    // (Cut again: the record keeps each mesh's own geometry from the first cut, so mending puts back the whole model.)
    let cut = this.cuts.find((c) => c.b === br);
    if (!cut) { cut = { b: br, meshes: [], made: [], at: this.now }; this.cuts.push(cut); }
    cut.at = this.now;
    for (const p of parts) {
      const mat = twoSided(p.mesh.material);
      if (p.off) {
        const piece = new Mesh(p.off, twoSided(p.mesh.material));
        _m.multiplyMatrices(inv, p.mesh.matrixWorld).decompose(piece.position, piece.quaternion, piece.scale);
        piece.castShadow = p.mesh.castShadow;
        group.add(piece);
      }
      if (!cut.meshes.some((m) => m.mesh === p.mesh)) cut.meshes.push({ mesh: p.mesh, geometry: p.mesh.geometry, material: p.mesh.material, visible: p.mesh.visible });
      if (p.keep) {
        p.mesh.geometry = p.keep; cut.made.push(p.keep);
        if (p.mesh.material !== mat) { p.mesh.material = mat; for (const m of Array.isArray(mat) ? mat : [mat]) cut.made.push(m); }
      } else p.mesh.visible = false;
    }
    this.d.scene.add(group);
    // What is left stands on its own collider, cut down to it.
    _box.setFromObject(root);
    const next = br.live.map((f) => cutGrid(f.kind === 'grid' ? f : gridOf(f, [{ y: _box.min.y, r: 0 }]), plane, gone));
    this.d.breakables.cleave(br, next, 'c' + ++this.serial);
    // It slides down the cut, then falls (a level cut is pushed off the far side).
    const g = new Vector3(0, -1, 0);
    const slope = g.clone().addScaledVector(plane.normal, -plane.normal.dot(g));
    // (It slides at least as if the cut were a 20° slope: a near-level cut is pushed off the far side, away from the hero.)
    let accel = Math.max(3.4, 9.8 * slope.length());
    if (slope.lengthSq() < 0.09) slope.set(pivot.x - from.x, 0, pivot.z - from.z);
    slope.normalize();
    const size = offBox.getSize(new Vector3());
    const across = Math.max(size.x, size.z) / 2;
    const axis = new Vector3(0, 1, 0).cross(new Vector3(slope.x, 0, slope.z)).normalize();
    if (axis.lengthSq() < 0.5) axis.set(1, 0, 0);
    this.falling.push({
      group, v: slope.clone().multiplyScalar(0.6).addScaledVector(gone, 0.4), axis, w: 0, slope, accel,
      cx: br.x, cz: br.z, clear: Math.max(1, br.r * 0.75), sliding: true,
      down: size.y / 2, across, t: 0, landed: false, foot: null, restT: 0,
    });
    return true;
  }

  private fall(dt: number): void {
    // (Frozen with the world: while time stands still, and while the game is paused.)
    if (this.active || !this.d.input.locked) return;
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.t += dt;
      const p = f.group.position;
      if (!f.landed) {
        // Down the cut until its middle is past the stump's edge (or 2 s), then it falls, tipping over.
        if (f.sliding && (Math.hypot(p.x - f.cx, p.z - f.cz) > f.clear || f.t > 2)) f.sliding = false;
        if (f.sliding) f.v.addScaledVector(f.slope, f.accel * dt);
        else { f.v.y -= 9.8 * dt; f.w = Math.min(1.6, f.w + dt * 2.5); }
        p.addScaledVector(f.v, dt);
        if (f.w) f.group.quaternion.premultiply(_q.setFromAxisAngle(f.axis, f.w * dt));
        const ground = this.d.heights.heightAt(p.x, p.z, p.y);
        const low = p.y - f.down * 0.7;
        if (!f.sliding && low <= ground) {
          p.y = ground + f.down * 0.7;
          f.landed = true;
          this.d.land?.(p.x, ground, p.z, Math.min(3, f.across));
          this.d.shake?.(Math.min(1, f.across / 4));
          // Solid while it lies there (nothing is walked through).
          f.foot = { kind: 'box', x: p.x, z: p.z, hw: f.across * 0.6, hd: f.across * 0.6, top: ground + f.down * 0.9, rubble: true };
          this.d.heights.add(f.foot);
        }
        if (p.y < -200) f.landed = true;
        continue;
      }
      f.restT += dt;
      // It lies a while, then sinks away.
      if (f.restT > 14) {
        if (f.foot) { this.d.heights.remove(f.foot); f.foot = null; }
        p.y -= dt * 0.8;
        if (f.restT > 18) { f.group.removeFromParent(); freeGroup(f.group); this.falling.splice(i, 1); }
      }
    }
  }

  /** A cut thing that broke and was rebuilt is whole again (Breakables.onRebuild). */
  rebuilt(b: Breakable): void {
    const i = this.cuts.findIndex((c) => c.b === b);
    if (i >= 0) { this.mend(this.cuts[i]); this.cuts.splice(i, 1); }
  }

  /** A cut left standing grows whole again after two minutes, out of sight of the hero. */
  private restore(): void {
    const hero = this.d.hero();
    for (let i = this.cuts.length - 1; i >= 0; i--) {
      const c = this.cuts[i];
      if (c.b.state !== 'intact' || this.now - c.at < 120) continue;
      if (Math.hypot(c.b.x - hero.x, c.b.z - hero.z) < 60) continue;
      this.mend(c);
      this.d.breakables.uncleave(c.b);
      this.cuts.splice(i, 1);
    }
  }

  private mend(c: Cut): void {
    for (const m of c.meshes) { m.mesh.geometry = m.geometry; m.mesh.material = m.material; m.mesh.visible = m.visible; }
    for (const x of c.made) x.dispose();
    c.made = [];
  }

  private draw(): void {
    const c = this.ctx;
    if (!c || !this.overlay) return;
    const W = innerWidth, H = innerHeight;
    if (this.overlay.width !== W || this.overlay.height !== H) { this.overlay.width = W; this.overlay.height = H; }
    c.clearRect(0, 0, W, H);
    const px = (v: Vector2) => [(v.x + 1) * W / 2, (1 - v.y) * H / 2] as const;
    const gold = '#ffd27a';
    c.save();
    c.shadowColor = '#ffc04a';
    c.lineCap = 'round';
    if (this.active) {
      // The clock: a ring of runes turning round the crosshair, and a hand.
      const R = Math.min(W, H) * 0.16, cx = W / 2, cy = H / 2;
      c.strokeStyle = 'rgba(255,210,122,0.55)'; c.shadowBlur = 12; c.lineWidth = 2;
      c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(cx, cy, R * 0.82, 0, Math.PI * 2); c.stroke();
      c.fillStyle = 'rgba(255,220,150,0.8)'; c.font = `${Math.round(R * 0.11)}px serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ';
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + this.spin * 0.25;
        c.fillText(runes[i], cx + Math.cos(ang) * R * 0.91, cy + Math.sin(ang) * R * 0.91);
      }
      const hand = -Math.PI / 2 + Math.min(1, this.held / CLEAVE_HOLD) * Math.PI * 2;
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(hand) * R * 0.7, cy + Math.sin(hand) * R * 0.7); c.stroke();
      // The line being drawn, and the cursor.
      if (this.from) {
        const [ax, ay] = px(this.from), [bx, by] = px(this.to);
        c.strokeStyle = gold; c.shadowBlur = 18; c.lineWidth = 3;
        c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
      }
      const [qx, qy] = px(this.cursor);
      c.strokeStyle = '#fff3d6'; c.shadowBlur = 8; c.lineWidth = 2;
      c.beginPath(); c.arc(qx, qy, 7, 0, Math.PI * 2); c.stroke();
    } else if (this.stroke >= 0) {
      // The stroke: a bright head runs along the line, the line behind it flares and fades.
      const k = Math.min(1, this.stroke / (STROKE * 0.6));
      const fade = 1 - Math.max(0, (this.stroke - STROKE * 0.6) / (STROKE * 0.4));
      const [ax, ay] = px(this.lineA), [bx, by] = px(this.lineB);
      const hx = ax + (bx - ax) * k, hy = ay + (by - ay) * k;
      c.globalAlpha = fade;
      c.strokeStyle = '#fff6dc'; c.shadowBlur = 30; c.lineWidth = 9;
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(hx, hy); c.stroke();
      c.strokeStyle = gold; c.lineWidth = 3;
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(hx, hy); c.stroke();
    }
    c.restore();
  }
}

/** Frees what a fallen piece was drawn with (its own geometry and its two-sided material clones). */
function freeGroup(g: Group): void {
  g.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    for (const x of Array.isArray(m.material) ? m.material : [m.material]) if (x.userData.cleaveClone) x.dispose();
  });
}

/** A clone of `m` drawn from both sides (a cut shell is open: its inside shows). */
function twoSided(m: Material | Material[]): Material | Material[] {
  const one = (x: Material) => { if (x.side === DoubleSide) return x; const c = x.clone(); c.side = DoubleSide; c.userData.cleaveClone = true; return c; };
  return Array.isArray(m) ? m.map(one) : one(m);
}

/** The screen point of `p`, or null behind the camera. */
function toScreen(p: Vector3, cam: PerspectiveCamera): Vector2 | null {
  _v.copy(p).project(cam);
  if (_v.z > 1 || _v.z < -1) return null;
  return new Vector2(_v.x, _v.y);
}

/** The world point `p` is within `tol` (screen units) of the segment a–b on screen. */
function pointOnLine(p: Vector3, cam: PerspectiveCamera, a: Vector2, b: Vector2, tol: number): boolean {
  const s = toScreen(p, cam);
  return !!s && segDist(s, a, b) <= tol;
}

function segDist(p: Vector2, a: Vector2, b: Vector2): number {
  const abx = b.x - a.x, aby = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / (abx * abx + aby * aby || 1)));
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}

/** The box's outline on screen meets the segment a–b (with a little slack). */
export function boxOnLine(box: Box3, cam: PerspectiveCamera, a: Vector2, b: Vector2): boolean {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, seen = 0;
  for (let k = 0; k < 8; k++) {
    const s = toScreen(new Vector3(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z), cam);
    if (!s) continue;
    seen++;
    x0 = Math.min(x0, s.x); y0 = Math.min(y0, s.y); x1 = Math.max(x1, s.x); y1 = Math.max(y1, s.y);
  }
  if (!seen) return false;
  const pad = 0.02;
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  // The segment against the rectangle: sample along it (a screen segment, 64 steps is plenty).
  for (let i = 0; i <= 64; i++) {
    const t = i / 64, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return true;
  }
  return false;
}

/** The cut as a break message's kind: the plane, the side that comes off, where the caster stood and the keys of what it cut. */
export function encode(plane: Plane, gone: Vector3, keys: string[], from: { x: number; z: number } = { x: 0, z: 0 }): string {
  const r = (v: number) => Math.round(v * 1e4) / 1e4;
  return [[plane.normal.x, plane.normal.y, plane.normal.z, plane.constant, gone.x, gone.y, gone.z, from.x, from.z].map(r).join(','), ...keys].join('|');
}

export function decode(code: string): { plane: Plane; gone: Vector3; from: { x: number; z: number }; keys: string[] } | null {
  const [head, ...keys] = code.split('|');
  const n = head.split(',').map(Number);
  if (n.length !== 9 || n.some((v) => !Number.isFinite(v))) return null;
  return { plane: new Plane(new Vector3(n[0], n[1], n[2]).normalize(), n[3]), gone: new Vector3(n[4], n[5], n[6]), from: { x: n[7], z: n[8] }, keys };
}
