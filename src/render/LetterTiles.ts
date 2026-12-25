/**
 * The red letter-blocks of a typo's bite (reel Dg-6zsGzvl-, "typos infect ... To ASCII"): where a glyph-drawn zombie
 * bites, red blocks with a letter on each pop out of the wound, fall, bounce once and come to rest scattered on the
 * ground round the body, lying flat, a pool of them that stays (the user's call: red tiles that pool like the reel).
 * No blood: letters.
 *
 * One InstancedMesh of small quads in a glyph cell's shape, each showing one glyph of AsciiPass's strip, unlit and
 * bright enough to come through the glyph shader as bright red letter cells. A hard cap by Quality (TILE_CAP): past
 * it the oldest tiles are thrown again. Nothing is built per frame, and nothing is uploaded once every tile is at rest.
 */
import {
  Color, DoubleSide, DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3,
} from 'three';
import { ASCII_RAMP, glyphAtlas } from './AsciiPass';

/** Most tiles alive at once, by Quality level. */
export const TILE_CAP = { high: 160, low: 80 } as const;
/** The user's red, and the dark red each tile varies toward a little. */
export const TILE_RED = 0xe2262b;
export const TILE_DARK = 0x8a1016;
/** How bright the unlit red is drawn (the letter half as bright again): no channel over 1.5, so nothing blows out. */
export const TILE_GAIN = 1.3;
/** How far from the bite (m, on the ground) the tiles come to rest. */
export const TILE_SPREAD = 1.2;
/** A tile's width (m), smallest and largest; it is 1.6 times as tall, a glyph cell's shape. */
export const TILE_SIZE = [0.13, 0.2] as const;
export const TILE_ASPECT = 1.6;
/** Gravity on a tile (m/s²), the share of its fall the one bounce throws back up, the share of its skid it keeps. */
export const TILE_G = 14;
export const TILE_BOUNCE = 0.3;
export const TILE_SKID = 0.45;
/** Seconds in the air before the bounce, shortest and longest. */
export const TILE_FLIGHT = [0.45, 0.75] as const;
/** How high over the ground a resting tile lies (m), plus a little more per tile so two never fight for a pixel. */
const TILE_LIFT = 0.03;

/** A tile's life: in the air, in the air again after its one bounce, at rest. */
export const TILE_FLY = 0, TILE_BOUNCED = 1, TILE_REST = 2;

/** What moves a tile (tileStep). `tilt` turns it about its own side: flat on the ground at a quarter turn. */
export interface Tile {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  tilt: number;
  /** Its tumble in the air (rad/s). */
  spin: number;
  phase: number;
}

/** The flat lie nearest a tilt (face up or face down). */
const flatOf = (tilt: number): number => Math.round((tilt - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2;

/**
 * One step of a tile: thrown, it flies and tumbles under gravity; the first time it meets the ground (at height
 * `ground`) it bounces once, losing most of its speed and turning flat; the second time it stays, flat, for good.
 */
export function tileStep(t: Tile, dt: number, ground: number): void {
  if (t.phase === TILE_REST) return;
  t.x += t.vx * dt;
  t.y += t.vy * dt - 0.5 * TILE_G * dt * dt;
  t.z += t.vz * dt;
  t.vy -= TILE_G * dt;
  if (t.phase === TILE_FLY) t.tilt += t.spin * dt;
  else t.tilt += (flatOf(t.tilt) - t.tilt) * Math.min(1, dt * 16);
  if (t.y > ground || t.vy > 0) return;
  t.y = ground;
  if (t.phase === TILE_FLY) {
    t.phase = TILE_BOUNCED;
    t.vy = -t.vy * TILE_BOUNCE;
    t.vx *= TILE_SKID;
    t.vz *= TILE_SKID;
  } else {
    t.phase = TILE_REST;
    t.vx = t.vy = t.vz = 0;
    t.tilt = flatOf(t.tilt);
  }
}

/**
 * Throws a tile from (x, y, z) so that, its bounce and all, it comes to rest at (tx, ground, tz), meeting the ground
 * the first time `flight` seconds from now.
 */
export function tileLaunch(t: Tile, x: number, y: number, z: number, tx: number, tz: number, ground: number, flight: number): void {
  t.x = x; t.y = y; t.z = z;
  t.phase = TILE_FLY;
  t.vy = (ground - y) / flight + 0.5 * TILE_G * flight;
  // (How long the bounce is in the air, at the pace it lands with; sideways it travels at TILE_SKID of its pace then.)
  const hop = (2 * TILE_BOUNCE * (TILE_G * flight - t.vy)) / TILE_G;
  const k = 1 / (flight + TILE_SKID * hop);
  t.vx = (tx - x) * k;
  t.vz = (tz - z) * k;
}

/** A fading tile's size, `t` seconds into a fade of `seconds`: whole, then shrinking smoothly to nothing. */
export function tileFade(t: number, seconds: number): number {
  const k = Math.min(1, Math.max(0, 1 - t / seconds));
  return k * k * (3 - 2 * k);
}

interface Slot extends Tile {
  live: boolean;
  /** The height it comes to rest at. */
  ground: number;
  yaw: number;
  size: number;
  /** Seconds into its fade, and the fade's length (0: not fading). */
  fadeT: number;
  fadeLen: number;
}

/** The first letter of the ramp (before it: the space and the faint signs, which would be blank blocks). */
const LETTERS = ASCII_RAMP.search(/[a-z]/);

const _m = new Matrix4();
const _p = new Vector3();
const _q = new Quaternion();
const _s = new Vector3();
const _e = new Euler();

export class LetterTiles {
  readonly mesh: InstancedMesh;
  readonly material: ShaderMaterial;
  private readonly tiles: Slot[] = [];
  private readonly look: InstancedBufferAttribute;
  private cap: number;
  /** The next slot to throw (the oldest, once all are in use), and how many slots have been used. */
  private next = 0;
  private used = 0;
  private alive = 0;
  /** Tiles in the air or fading: 0 means there is nothing to move or upload. */
  private busy = 0;

  constructor(level: keyof typeof TILE_CAP = 'high') {
    this.cap = TILE_CAP[level];
    const max = TILE_CAP.high;
    const geo = new PlaneGeometry(1, TILE_ASPECT);
    // Per tile: its glyph's place in the strip, and how far toward the full red it is (0 the dark red).
    this.look = new InstancedBufferAttribute(new Float32Array(max * 2), 2);
    this.look.setUsage(DynamicDrawUsage);
    geo.setAttribute('aTile', this.look);
    this.material = new ShaderMaterial({
      fog: true,
      side: DoubleSide,
      uniforms: {
        fogColor: { value: new Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 }, fogDensity: { value: 0.01 },
        tGlyphs: { value: glyphAtlas() }, uCount: { value: ASCII_RAMP.length },
        uRed: { value: new Color(TILE_RED) }, uDark: { value: new Color(TILE_DARK) }, uGain: { value: TILE_GAIN },
      },
      vertexShader: /* glsl */ `
        attribute vec2 aTile;
        varying vec2 vUv;
        varying vec2 vTile;
        #include <fog_pars_vertex>
        void main() {
          vUv = uv;
          vTile = aTile;
          vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tGlyphs;
        uniform float uCount, uGain;
        uniform vec3 uRed, uDark;
        varying vec2 vUv;
        varying vec2 vTile;
        #include <fog_pars_fragment>
        void main() {
          // The block in its red, its letter burning brighter on it (the strip is white glyphs on black).
          float g = texture2D(tGlyphs, vec2((vTile.x + clamp(vUv.x, 0.04, 0.96)) / uCount, vUv.y)).r;
          gl_FragColor = vec4(mix(uDark, uRed, vTile.y) * uGain * (0.8 + 0.7 * g), 1.0);
          #include <fog_fragment>
        }`,
    });
    this.mesh = new InstancedMesh(geo, this.material, max);
    this.mesh.name = 'letter-tiles';
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.visible = false;
    // (They move: the bounds three would work out once, from the first burst, would cull the later ones.)
    this.mesh.frustumCulled = false;
    for (let i = 0; i < max; i++) this.tiles.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, tilt: 0, spin: 0, phase: TILE_REST, live: false, ground: 0, yaw: 0, size: 0, fadeT: 0, fadeLen: 0 });
  }

  /** Tiles alive (in the air, at rest or fading). */
  get live(): number {
    return this.alive;
  }

  /** True once nothing is moving or fading: update has nothing to do. */
  get settled(): boolean {
    return this.busy === 0;
  }

  /** The cap for a Quality level; tiles over a lower cap go at once. */
  setQuality(level: keyof typeof TILE_CAP): void {
    const cap = this.cap = TILE_CAP[level];
    for (let i = cap; i < this.used; i++) if (this.tiles[i].live) { this.tiles[i].live = false; this.alive--; }
    if (this.used > cap) { this.used = cap; this.mesh.count = cap; }
    if (this.next >= cap) this.next = 0;
    if (this.alive === 0) this.empty();
  }

  /**
   * `n` tiles pop out of the bite at `at` and land scattered within TILE_SPREAD of it, on the ground `groundAt(x, z)`
   * gives (asked once per tile, for where it will lie). Past the cap the oldest tiles are thrown again.
   */
  burst(at: Vector3, n: number, groundAt: (x: number, z: number) => number, rnd: () => number = Math.random): void {
    if (n <= 0) return;
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (i + 1) % this.cap;
      if (i >= this.used) this.used = i + 1;
      const t = this.tiles[i];
      if (!t.live) { t.live = true; this.alive++; }
      // Where it will lie: anywhere on the disc round the bite but its very middle (the body is there).
      const a = rnd() * Math.PI * 2, r = TILE_SPREAD * Math.sqrt(0.06 + 0.94 * rnd());
      const tx = at.x + Math.cos(a) * r, tz = at.z + Math.sin(a) * r;
      t.ground = groundAt(tx, tz) + TILE_LIFT + (i % 16) * 0.003;
      tileLaunch(t, at.x, Math.max(at.y, t.ground + 0.05), at.z, tx, tz, t.ground, TILE_FLIGHT[0] + rnd() * (TILE_FLIGHT[1] - TILE_FLIGHT[0]));
      t.tilt = rnd() * Math.PI * 2;
      t.spin = (6 + rnd() * 8) * (rnd() < 0.5 ? -1 : 1);
      t.yaw = rnd() * Math.PI * 2;
      t.size = TILE_SIZE[0] + rnd() * (TILE_SIZE[1] - TILE_SIZE[0]);
      t.fadeT = t.fadeLen = 0;
      const dark = rnd();
      this.look.setXY(i, LETTERS + Math.min(ASCII_RAMP.length - LETTERS - 1, Math.floor(rnd() * (ASCII_RAMP.length - LETTERS))), 1 - 0.55 * dark * dark);
      this.place(i, t, 1);
    }
    this.busy = Math.max(1, this.busy);
    this.look.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.count = this.used;
    this.mesh.visible = true;
  }

  /** Every tile there is now shrinks out over `seconds` (the pool clears); tiles thrown afterwards do not. */
  fade(seconds: number): void {
    if (this.alive === 0) return;
    for (let i = 0; i < this.used; i++) {
      const t = this.tiles[i];
      if (t.live) { t.fadeLen = Math.max(1e-3, seconds); t.fadeT = 0; }
    }
    this.busy = Math.max(1, this.busy);
  }

  update(dt: number): void {
    if (this.busy === 0) return;
    let busy = 0;
    for (let i = 0; i < this.used; i++) {
      const t = this.tiles[i];
      if (!t.live || (t.phase === TILE_REST && t.fadeLen === 0)) continue;
      tileStep(t, dt, t.ground);
      let scale = 1;
      if (t.fadeLen > 0) {
        t.fadeT += dt;
        scale = tileFade(t.fadeT, t.fadeLen);
        if (t.fadeT >= t.fadeLen) { t.live = false; t.fadeLen = 0; t.phase = TILE_REST; this.alive--; }
      }
      this.place(i, t, scale);
      if (t.live && (t.phase !== TILE_REST || t.fadeLen > 0)) busy++;
    }
    this.busy = busy;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.alive === 0) this.empty();
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    // (The glyph strip is AsciiPass's too: it stays.)
    this.material.dispose();
    this.mesh.dispose();
  }

  /** Nothing left alive: nothing drawn, and the next burst starts from the first slot. */
  private empty(): void {
    this.used = this.next = this.busy = 0;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  private place(i: number, t: Slot, scale: number): void {
    _q.setFromEuler(_e.set(t.tilt, t.yaw, 0, 'YXZ'));
    this.mesh.setMatrixAt(i, _m.compose(_p.set(t.x, t.y, t.z), _q, _s.setScalar(t.size * scale)));
  }
}
