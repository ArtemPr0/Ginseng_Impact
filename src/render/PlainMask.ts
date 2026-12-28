/**
 * Plain bodies in a frame of text (reel Dg-6zsGzvl-, "typos infect ... To ASCII"): the Glyph Gorge is redrawn as
 * glyphs by AsciiPass, but the people who run into its yard are drawn normally, in full colour, until a typo's bite
 * overwrites them, glyph cell by glyph cell, from the bite outward.
 *
 * PlainMask is the list of such bodies. PlainMaskPass, right after the scene's own pass in the composer, draws just
 * those bodies again into a small one-channel target: each fragment writes how plain the body still is there, and is
 * thrown away unless it is the very surface the frame shows at that pixel (the composer's depth, read as a texture),
 * so a body behind a wall or behind another body is not masked, nor is a glow hung in the air round it. AsciiPass
 * reads that target once per glyph cell (its tMask). A mask in the colour buffer's alpha would not live that long:
 * bloom adds into the buffer and FXAA rewrites it.
 *
 * One convention: `amount()` is how plain a body still is (1 as drawn, 0 all glyphs), and the overwrite's progress is
 * k = 1 - amount. With a bite point (`from`) the overwrite is a front moving out from it (plainAt); without one the
 * whole body goes at once, cell by cell (AsciiPass flips each cell at its own threshold).
 *
 * Nothing is drawn, cleared or allocated per frame while no registered body is plain and in view.
 */
import {
  Color, DepthTexture, DoubleSide, Frustum, LinearFilter, Matrix4, NoBlending, RGBAFormat, Scene, ShaderMaterial, Sphere, UnsignedByteType,
  Vector2, Vector3, WebGLRenderTarget, type Camera, type Object3D, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from 'three';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';

/** How wide the overwrite's front is (m): from all glyphs to all plain. */
export const PLAIN_FEATHER = 0.35;
/** A body's size when it is not given (m): the farthest any part of it is from the bite. */
export const PLAIN_REACH = 2;
/** How far (m) a fragment may be from the surface the frame shows at its pixel and still be that body. */
export const PLAIN_SKIN = 0.15;
/** The mask's share of the frame's resolution, by Quality level: a half, a quarter on Low. */
export const PLAIN_SCALE = { high: 0.5, low: 0.25 } as const;

/**
 * How plain (1) or overwritten (0) a point `dist` metres from the bite is, the overwrite `k` (0..1) of the way across
 * a body `reach` metres big: k 0 is plain everywhere, k 1 glyphs everywhere within reach. Mirrors the mask shader.
 */
export function plainAt(dist: number, k: number, reach: number, feather = PLAIN_FEATHER): number {
  return Math.min(1, Math.max(0, (dist - (k * (reach + feather) - feather)) / feather));
}

/** `?plain=0` switches the whole thing off (every body is glyphs, the composer keeps its plain depth buffer). */
export function plainEnabled(search: string): boolean {
  return new URLSearchParams(search).get('plain') !== '0';
}

/**
 * Gives a render target's depth a texture a shader can read, once (the composer's two buffers, the first time a
 * plain body is in view). The target is rebuilt whole on its next use, as after a resize. True when it changed.
 */
export function readableDepth(target: WebGLRenderTarget): boolean {
  if (target.depthTexture) return false;
  target.depthTexture = new DepthTexture(target.width, target.height);
  target.dispose();
  return true;
}

export interface PlainOptions {
  /** How plain the body is now: 1 as drawn, 0 all glyphs (the overwrite is k = 1 - amount). Asked once a frame. */
  amount(): number;
  /** The world point the overwrite spreads from (the bite); without it the whole body goes at once, cell by cell. */
  from?(): Vector3;
  /** The body's size (m): the farthest any part of it is from `from`. Default PLAIN_REACH. */
  reach?: number;
  /**
   * What the mask says it is (MARKS): a plain body; blood (LetterSpill's pool: AsciiPass draws its cells as red
   * letters on dark red); spray (LetterSpill's beads and their marks: red letters with nothing behind them); a typo
   * (its glyphs in the infected's green); or a body turning into one (plain by its amount, and a typo's green where
   * it is already text).
   */
  mark?: PlainMark;
}

export type PlainMark = 'plain' | 'blood' | 'spray' | 'typo' | 'turning';
/**
 * Each mark's channels of the mask: red (how plain, times the body's amount), green (the spill: its pool whole, its
 * beads at a lower level, AsciiPass SPILL_LEVEL), blue (a typo's).
 */
export const MARKS: Record<PlainMark, readonly [number, number, number]> = { plain: [1, 0, 0], blood: [0, 1, 0], spray: [0, 0.4, 0], typo: [0, 0, 1], turning: [1, 0, 1] };

/**
 * What the mask holds where a body of that mark shows, `a` of it still plain there (the shader's own sum): plain by
 * `a`; blood; a typo's. One turning is a typo's only where he is no longer plain: the text pass inks a typo's cells
 * whole, and a pilgrim not yet bitten wore a green fringe of that ink round his outline.
 */
export function markOut(mark: PlainMark, a: number): [number, number, number] {
  const [r, g, b] = MARKS[mark];
  return [r * a, g, b * (1 - r * a)];
}

export interface PlainEntry {
  readonly root: Object3D;
  readonly amount: () => number;
  readonly from: (() => Vector3) | null;
  readonly reach: number;
  readonly mark: PlainMark;
  /** This frame's overwrite (k = 1 - amount), set as the pass picks who to draw. */
  k: number;
}

/** The bodies that stay plain in the text. */
export class PlainMask {
  readonly entries: PlainEntry[] = [];

  /** Registers `root` (and all under it); returns the call that takes it off again. A body added twice keeps its last settings. */
  add(root: Object3D, opts: PlainOptions): () => void {
    this.drop(root);
    const entry: PlainEntry = { root, amount: opts.amount, from: opts.from ?? null, reach: opts.reach ?? PLAIN_REACH, mark: opts.mark ?? 'plain', k: 0 };
    this.entries.push(entry);
    return () => { const i = this.entries.indexOf(entry); if (i >= 0) this.entries.splice(i, 1); };
  }

  any(): boolean {
    return this.entries.length > 0;
  }

  private drop(root: Object3D): void {
    for (let i = this.entries.length - 1; i >= 0; i--) if (this.entries[i].root === root) this.entries.splice(i, 1);
  }
}

const VERTEX = /* glsl */ `
  #include <common>
  #include <batching_pars_vertex>
  #include <morphtarget_pars_vertex>
  #include <skinning_pars_vertex>
  varying vec3 vWorld;
  varying float vDepth;
  void main() {
    #include <batching_vertex>
    #include <skinbase_vertex>
    #include <morphinstance_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    #include <skinning_vertex>
    #include <project_vertex>
    vec4 w = vec4(transformed, 1.0);
    #ifdef USE_BATCHING
      w = batchingMatrix * w;
    #endif
    #ifdef USE_INSTANCING
      w = instanceMatrix * w;
    #endif
    vWorld = (modelMatrix * w).xyz;
    vDepth = -mvPosition.z;
  }`;

const FRAGMENT = /* glsl */ `
  #include <packing>
  uniform sampler2D tDepth;
  uniform vec2 uInv;
  uniform float uNear, uFar, uSkin, uK, uReach, uFeather, uSpread;
  uniform vec3 uFrom;
  uniform vec3 uMark;
  varying vec3 vWorld;
  varying float vDepth;
  float plainAt(float dist, float k, float reach, float feather) {
    return clamp((dist - (k * (reach + feather) - feather)) / feather, 0.0, 1.0);
  }
  void main() {
    // Only where this body is the surface the frame shows: not behind a wall or another body, and not a glow or a
    // sprite of its own hung in the air (those wrote no depth, so what the frame shows behind them is far off).
    float seen = -perspectiveDepthToViewZ(texture2D(tDepth, gl_FragCoord.xy * uInv).x, uNear, uFar);
    if (abs(vDepth - seen) > uSkin) discard;
    float a = uSpread > 0.5 ? plainAt(distance(vWorld, uFrom), uK, uReach, uFeather) : 1.0 - uK;
    // (One turning is a typo's only where he is no longer plain: markOut.)
    gl_FragColor = vec4(uMark.r * a, uMark.g, uMark.b * (1.0 - uMark.r * a), 1.0);
  }`;

const _proj = new Matrix4();
const _frustum = new Frustum();
const _sphere = new Sphere();
const _clear = new Color();

/** True when `o` and everything over it is shown, up to a scene. */
function shown(o: Object3D): boolean {
  let top = o;
  for (let p: Object3D | null = o; p; p = p.parent) { if (!p.visible) return false; top = p; }
  return (top as Scene).isScene === true;
}

/**
 * The composer pass that draws the mask (see the file's head). `prepare` decides each frame whether there is anything
 * to draw and switches the pass on or off; the composer sizes it (setSize, in device pixels) with every other pass.
 * Perspective cameras only (the game's).
 */
export class PlainMaskPass extends Pass {
  readonly mask = new PlainMask();
  /** Red: how plain the frame is there (0 where no plain body shows). Green: the spill. Blue: a typo (MARKS). */
  readonly target: WebGLRenderTarget;
  /** Worn by every body drawn into the mask: unlit, skinned with the body, discarding what the frame does not show. */
  readonly material: ShaderMaterial;
  private readonly holder = new Scene();
  private readonly live: PlainEntry[] = [];
  /** Whether any of the spill (the marks 'blood' and 'spray') is drawn this frame: set by prepare. */
  spill = false;
  private camera: Camera | null = null;
  /** The mask's share of the frame's resolution (PLAIN_SCALE). */
  private scale: number = PLAIN_SCALE.high;
  private fullW = 1;
  private fullH = 1;

  constructor() {
    super();
    this.needsSwap = false;
    this.enabled = false;
    this.target = new WebGLRenderTarget(1, 1, { format: RGBAFormat, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.target.texture.name = 'PlainMask';
    this.material = new ShaderMaterial({
      uniforms: {
        tDepth: { value: null as Texture | null }, uInv: { value: new Vector2(1, 1) }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uSkin: { value: PLAIN_SKIN },
        uK: { value: 0 }, uReach: { value: PLAIN_REACH }, uFeather: { value: PLAIN_FEATHER }, uSpread: { value: 0 }, uFrom: { value: new Vector3() }, uMark: { value: new Vector3(1, 0, 0) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: DoubleSide,
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.holder.overrideMaterial = this.material;
    // (The bodies are the scene's own: their places were worked out when it was drawn, a moment ago.)
    this.holder.matrixWorldAutoUpdate = false;
  }

  /** The mask AsciiPass reads. */
  get texture(): Texture {
    return this.target.texture;
  }

  /**
   * Before the composer runs: picks the registered bodies that are plain at all (amount > 0), shown and in the
   * camera's view, and switches the pass on only if there is one. `on` false (the kill switch, a frame that is not
   * text) keeps it off whatever is registered. Returns whether the pass will draw.
   */
  prepare(camera: Camera, on = true): boolean {
    const live = this.live;
    live.length = 0;
    const entries = this.mask.entries;
    if (on && entries.length > 0) {
      this.camera = camera;
      if (camera.parent === null && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
      _frustum.setFromProjectionMatrix(_proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const amount = e.amount();
        // (One turning into a typo stays when it is all text: it is marked a typo's until the real one takes its place.)
        if (!(amount > 0 || e.mark === 'turning') || !shown(e.root)) continue;
        _sphere.center.setFromMatrixPosition(e.root.matrixWorld);
        _sphere.radius = e.reach + 1;
        if (!_frustum.intersectsSphere(_sphere)) continue;
        e.k = 1 - Math.max(0, Math.min(1, amount));
        live.push(e);
      }
    }
    this.enabled = live.length > 0;
    let spill = false;
    for (let i = 0; i < live.length && !spill; i++) spill = live[i].mark === 'blood' || live[i].mark === 'spray';
    this.spill = spill;
    return this.enabled;
  }

  /** `scale`: the mask's share of the frame's resolution (PLAIN_SCALE). */
  setScale(scale: number): void {
    if (scale === this.scale) return;
    this.scale = scale;
    this.setSize(this.fullW, this.fullH);
  }

  /** `width`, `height`: the frame's, in device pixels (the composer calls this with its own size). */
  setSize(width: number, height: number): void {
    this.fullW = width;
    this.fullH = height;
    this.target.setSize(Math.max(1, Math.round(width * this.scale)), Math.max(1, Math.round(height * this.scale)));
  }

  /** `readBuffer` holds the scene just drawn (the scene's pass does not swap), its depth a texture (readableDepth). */
  render(renderer: WebGLRenderer, _writeBuffer: WebGLRenderTarget, readBuffer: WebGLRenderTarget): void {
    const camera = this.camera as PerspectiveCamera | null, depth = readBuffer.depthTexture;
    const u = this.material.uniforms;
    const prevTarget = renderer.getRenderTarget(), prevAuto = renderer.autoClear, prevAlpha = renderer.getClearAlpha();
    renderer.getClearColor(_clear);
    // (A render of one body must not take the shadow map's turn from the scene.)
    const shadows = renderer.shadowMap, prevNeeds = shadows.needsUpdate, prevShadowAuto = shadows.autoUpdate;
    shadows.needsUpdate = false;
    shadows.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    // (The last thing the scene drew may have left colour writes off; the clear would then clear nothing.)
    renderer.state.buffers.color.setMask(true);
    renderer.clear(true, false, false);
    if (camera && depth) {
      renderer.autoClear = false;
      u.tDepth.value = depth;
      u.uNear.value = camera.near;
      u.uFar.value = camera.far;
      (u.uInv.value as Vector2).set(1 / this.target.width, 1 / this.target.height);
      const live = this.live, list = this.holder.children;
      for (let i = 0; i < live.length; i++) {
        const e = live[i];
        u.uK.value = e.k;
        u.uReach.value = e.reach;
        u.uSpread.value = e.from ? 1 : 0;
        (u.uMark.value as Vector3).fromArray(MARKS[e.mark]);
        if (e.from) (u.uFrom.value as Vector3).copy(e.from());
        // (The body stays where it is in the scene: the holder only lists it, to draw it alone in the mask's material.)
        list.length = 0;
        list.push(e.root);
        // (A horde is one draw: those next in the list with the same to say, and no bite point of their own.)
        if (!e.from) while (i + 1 < live.length && !live[i + 1].from && live[i + 1].mark === e.mark && live[i + 1].k === e.k && live[i + 1].reach === e.reach) list.push(live[++i].root);
        renderer.render(this.holder, camera);
      }
      list.length = 0;
    }
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(_clear, prevAlpha);
    renderer.autoClear = prevAuto;
    shadows.needsUpdate = prevNeeds;
    shadows.autoUpdate = prevShadowAuto;
  }

  dispose(): void {
    this.target.dispose();
    this.material.dispose();
  }
}
