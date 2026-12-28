import {
  ACESFilmicToneMapping, Camera, HalfFloatType, PCFShadowMap, Scene, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
  type PerspectiveCamera,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { PLAIN_SCALE, PlainMaskPass, plainEnabled, readableDepth, type PlainMask } from './PlainMask';
import { AsciiPass, matrixState, textCell } from './AsciiPass';
import { ShatterCues, ShatterPass, breakReach, screenPoint, type ShatterCue } from './ShatterPass';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { guardHighPass, guardOutput } from './HdrGuard';
import { WIND } from './Materials';
import { PALETTE } from './palette';

/**
 * Linear-space grade, folded into the output pass just before tone mapping so it costs no extra full-screen pass:
 * the trip warp (swirl, ripple, RGB split, hue drift), the hit pulse (a short radial RGB split and a brightness
 * lift on the trip's split path), saturation, a cobalt lift in the shadows, contrast and a cinematic vignette.
 */
const GRADE_UNIFORMS = 'uniform vec3 uLift; uniform float uVignette; uniform float uContrast; uniform float uSaturation; uniform float uTrip; uniform float uPulse; uniform float uTime; uniform vec3 uTint;';
const GRADE_GLSL = /* glsl */ `
  {
    vec2 uv = vUv;
    vec3 col;
    vec2 c = uv - 0.5;
    float r = length(c);
    // One RGB split serves the trip and the pulse (whose fringe grows toward the frame's edge); at uPulse 0 this
    // is exactly the trip's own split, and with both at 0 the frame passes through untouched.
    float split = max(uTrip, uPulse * (0.25 + r));
    if (split > 0.001) {
      if (uTrip > 0.001) {
        // Trip: the frame swirls around the centre and breathes in rings.
        float a = atan(c.y, c.x) + uTrip * (0.9 * sin(uTime * 0.6) + 0.5) * (1.0 - smoothstep(0.0, 0.75, r)) * 1.4;
        r *= 1.0 + uTrip * 0.035 * sin(r * 34.0 - uTime * 5.0);
        uv = 0.5 + vec2(cos(a), sin(a)) * r;
      }
      vec2 sp = normalize(c + 1e-4) * split * 0.012;
      col = vec3(texture2D(tDiffuse, uv + sp).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - sp).b);
      if (uTrip > 0.001) {
        // Hue drift: rotate the colour around the grey axis.
        float h = uTrip * (uTime * 1.3 + r * 9.0);
        vec3 k = vec3(0.57735);
        col = col * cos(h) + cross(k, col) * sin(h) + k * dot(k, col) * (1.0 - cos(h));
        col = max(col, 0.0) * (1.0 + uTrip * 0.25);
      }
      // The pulse's brightness lift, gone with it (small: the frame must stay deep blue, not go pale).
      col = col * (1.0 + uPulse * 0.2) + uPulse * 0.015;
    } else {
      col = gl_FragColor.rgb;
    }
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(lum), col, uSaturation);
    col *= uTint;
    col += uLift * (1.0 - smoothstep(0.0, 0.35, lum));
    col = (col - 0.5 * 0.18) * uContrast + 0.5 * 0.18;
    float d = distance(vUv, vec2(0.5));
    col *= 1.0 - uVignette * smoothstep(0.35, 0.95, d);
    gl_FragColor.rgb = max(col, 0.0);
  }`;

/** How a world is graded: bloom on emissives, colour and exposure. Zones blend toward their look (see setLook). */
export interface Look {
  bloom: number;
  radius: number;
  threshold: number;
  saturation: number;
  contrast: number;
  vignette: number;
  exposure: number;
  lift: [number, number, number];
  /** How much of the frame is drawn in text glyphs (AsciiPass; the Glyph Gorge). Default 0. */
  ascii?: number;
  /** A colour the whole frame is multiplied by after saturation (round 10's spell grades). Default white. */
  tint?: [number, number, number];
  /** How fast the grade blends toward this look (per second; default 2.5, about a second). */
  rate?: number;
}

/** Per-world looks. The island is the reference night (#28): deep cobalt, neon glows that bloom hard. */
export const LOOKS: Record<string, Look> = {
  island: { bloom: 0.7, radius: 0.6, threshold: 0.78, saturation: 1.18, contrast: 1.1, vignette: 0.5, exposure: 0.92, lift: [0.004, 0.01, 0.04] },
  // Cleave's stopped time (DgPicT6vX8W): the world drained pale and grey, a warm wash over it.
  cleave: { bloom: 0.5, radius: 0.6, threshold: 0.85, saturation: 0.22, contrast: 0.92, vignette: 0.55, exposure: 1.25, lift: [0.05, 0.045, 0.035] },
  galaxy: { bloom: 0.75, radius: 0.65, threshold: 0.75, saturation: 1.25, contrast: 1.08, vignette: 0.45, exposure: 1.0, lift: [0.01, 0.006, 0.04] },
  dream: { bloom: 0.9, radius: 0.75, threshold: 0.65, saturation: 1.4, contrast: 1.05, vignette: 0.35, exposure: 1.05, lift: [0.02, 0.005, 0.03] },
  graveyard: { bloom: 0.65, radius: 0.6, threshold: 0.78, saturation: 1.15, contrast: 1.14, vignette: 0.62, exposure: 0.95, lift: [0.025, 0.008, 0.04] },
  sunken: { bloom: 0.7, radius: 0.7, threshold: 0.75, saturation: 1.15, contrast: 1.05, vignette: 0.55, exposure: 0.95, lift: [0.0, 0.015, 0.05] },
  treehouse: { bloom: 0.65, radius: 0.6, threshold: 0.78, saturation: 1.15, contrast: 1.08, vignette: 0.55, exposure: 1.0, lift: [0.01, 0.01, 0.04] },
  // The kingdom's quarters at night (the @returndark reels): deep purple, glows that bloom, heavier vignette.
  'lean-night': { bloom: 0.85, radius: 0.7, threshold: 0.68, saturation: 1.3, contrast: 1.14, vignette: 0.6, exposure: 0.95, lift: [0.012, 0.0, 0.05] },
  vale: { bloom: 0.72, radius: 0.62, threshold: 0.76, saturation: 1.2, contrast: 1.1, vignette: 0.5, exposure: 0.95, lift: [0.0, 0.012, 0.04] },
  'lean-snow': { bloom: 0.7, radius: 0.65, threshold: 0.75, saturation: 1.12, contrast: 1.12, vignette: 0.58, exposure: 0.92, lift: [0.0, 0.01, 0.055] },
  // Indoors by firelight (Dd5Bqt7vQ5T's tavern): candles bloom, the shadows lift warm, the corners close in.
  'tavern-room': { bloom: 0.85, radius: 0.7, threshold: 0.7, saturation: 1.15, contrast: 1.1, vignette: 0.65, exposure: 1.0, lift: [0.025, 0.01, 0.0] },
  // The crypt bar (DeldocTvFiB): cold stone, candle pools, green eyes that bloom.
  'lune-castle': { bloom: 0.85, radius: 0.7, threshold: 0.7, saturation: 1.18, contrast: 1.1, vignette: 0.66, exposure: 1.0, lift: [0.014, 0.004, 0.03] },
  pit: { bloom: 0.75, radius: 0.65, threshold: 0.74, saturation: 1.2, contrast: 1.1, vignette: 0.55, exposure: 1.0, lift: [0.004, 0.008, 0.035] },
  'castle-hall': { bloom: 0.8, radius: 0.7, threshold: 0.72, saturation: 1.15, contrast: 1.1, vignette: 0.66, exposure: 1.0, lift: [0.004, 0.008, 0.03] },
  // The Glyph Gorge (Df-HyTeOhox): drawn in letters; little bloom, so the glyphs stay crisp.
  ascii: { bloom: 0.25, radius: 0.4, threshold: 0.9, saturation: 1.25, contrast: 1.15, vignette: 0.45, exposure: 1.15, lift: [0.0, 0.0, 0.0], ascii: 1 },
  // Goblin Hollow (DfaZGEXvxZt): red windows and violet water that bloom, rich saturation, the wood closing in.
  goblins: { bloom: 0.8, radius: 0.65, threshold: 0.72, saturation: 1.25, contrast: 1.08, vignette: 0.55, exposure: 1.05, lift: [0.02, 0.0, 0.05] },
  // The Star Sea (Dfe2AcaPqWM): saturated nebula reds and violets, glows that bloom, the edges closing in.
  starsea: { bloom: 0.85, radius: 0.7, threshold: 0.7, saturation: 1.3, contrast: 1.1, vignette: 0.55, exposure: 1.0, lift: [0.02, 0.0, 0.05] },
  // The Bone Quarter (Dgsyfypzjri): torch-orange and gold on a purple night, saturated, a little warm in the lift.
  bones: { bloom: 0.9, radius: 0.65, threshold: 0.66, saturation: 1.22, contrast: 1.12, vignette: 0.55, exposure: 1.12, lift: [0.04, 0.012, 0.04] },
  // Round 10's spell grades (combat/SmallMagic): Crimson Domain's world of red and black (DgbdLRHAOSs), Azure Pull's
  // daylight drained to night blue (DgxYfTJySSi), the Thunder Spear's stormy blue flash (DgiMwGhKfYd). They come on fast.
  crimson: { bloom: 0.95, radius: 0.7, threshold: 0.6, saturation: 0.08, contrast: 1.6, vignette: 0.78, exposure: 1.0, lift: [0.05, 0.0, 0.0], tint: [1.9, 0.26, 0.2], rate: 9 },
  azure: { bloom: 0.9, radius: 0.7, threshold: 0.6, saturation: 0.6, contrast: 1.2, vignette: 0.66, exposure: 0.7, lift: [0.0, 0.01, 0.08], tint: [0.38, 0.66, 1.45], rate: 9 },
  storm: { bloom: 0.85, radius: 0.7, threshold: 0.65, saturation: 0.8, contrast: 1.2, vignette: 0.55, exposure: 0.95, lift: [0.0, 0.01, 0.06], tint: [0.72, 0.86, 1.25], rate: 9 },
  // Round 11, Convergence (the twin-orb reels DhDfL5aPBKW / DhGU7qWOhUU): the world dimmed and washed violet while the
  // two orbs are brought together, so they and their lightning are the brightest things in it.
  violet: { bloom: 0.95, radius: 0.7, threshold: 0.6, saturation: 0.55, contrast: 1.25, vignette: 0.7, exposure: 0.6, lift: [0.02, 0.0, 0.07], tint: [0.8, 0.45, 1.5], rate: 7 },
  // The Endless Halls: sickly flat light, a little washed, the panels blooming.
  halls: { bloom: 0.4, radius: 0.5, threshold: 0.85, saturation: 0.9, contrast: 1.04, vignette: 0.6, exposure: 0.9, lift: [0.01, 0.014, 0.03] },
  'crypt-room': { bloom: 0.85, radius: 0.7, threshold: 0.68, saturation: 1.15, contrast: 1.14, vignette: 0.68, exposure: 0.98, lift: [0.012, 0.008, 0.02] },
};

/** A spell's look written over a text place, made once for each pair (the loop asks every frame). */
const written = new Map<Look, Map<Look, Look>>();
/**
 * The grade of this frame: the place's own, or a spell's (or Cleave's) over it. A spell's look knows nothing of text,
 * so over the Glyph Gorge it keeps the place's: Convergence fired there drew the world plainly for a second.
 */
export function frameLook(place: Look, spell: Look | null): Look {
  if (!spell) return place;
  if (!place.ascii) return spell;
  let by = written.get(place);
  if (!by) written.set(place, (by = new Map()));
  let l = by.get(spell);
  if (!l) by.set(spell, (l = { ...spell, ascii: place.ascii }));
  return l;
}

const _p = new Vector3();
const _q = new Vector3();

/** Pixel-ratio range for the adaptive resolution governor and the frame-time band it keeps. */
const MAX_RATIO = 1.25;
const MIN_RATIO = 0.8;
const SLOW_MS = 25;
const FAST_MS = 14;

/**
 * Cinematic pipeline: half-float render (no MSAA) → quarter-resolution bloom on emissives → grade, trip warp and
 * vignette folded into the output pass → ACES + sRGB → (a spell's screen break, ShatterPass, while one is cast) → FXAA.
 * Shadows: PCF shadow map from the moon, redrawn every shadowEvery frames (Quality). The look blends per world (setLook)
 * and the trip effect fades in and out (trip).
 */
export class Renderer {
  readonly gl: WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  /** The mask of the bodies that stay plain in the text (PlainMask); `?plain=0` switches it off for good. */
  private readonly plain = new PlainMaskPass();
  private readonly plainOn = plainEnabled(location.search);
  private readonly bloom: UnrealBloomPass;
  private readonly fxaa: ShaderPass;
  private readonly ascii: AsciiPass;
  /** The screen itself breaking (round 11: Worldbreaker's shattered frame, Convergence's beat of black); off at rest. */
  private readonly shatter: ShatterPass;
  private readonly breaks = new ShatterCues();
  /** Drawn the cheap way (Quality Low): one tap a pixel, no colour fringe, no stars, bigger shards. */
  shatterCheap = false;
  /** Matrix vision (the dokkaebi's power, DgDis3ozpku): from, until (s, performance clock). */
  private matrixFrom = 0;
  private matrixUntil = 0;
  private readonly grade: Record<string, { value: unknown }>;
  private readonly look: Look = { ...LOOKS.island, lift: [...LOOKS.island.lift], ascii: 0 };
  private target: Look = LOOKS.island;
  private tripLevel = 0;
  private tripUntil = 0;
  private tripPeak = 0;
  private pulseLevel = 0;
  private frameIndex = 0;
  private width = 1;
  private height = 1;
  private ratio = Math.min(window.devicePixelRatio, MAX_RATIO);
  private frameMs = 16;
  private lastFrame = 0;
  private nextCheck = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.gl = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    // Clipping planes on single materials (Materials.clipAbove: the sky dock's island without its tree).
    this.gl.localClippingEnabled = true;
    // At most 1.25× on Retina (1.5× cost ~45% more pixels for little visible gain); the governor may go lower.
    this.gl.setPixelRatio(this.ratio);
    this.gl.toneMapping = ACESFilmicToneMapping;
    this.gl.toneMappingExposure = this.look.exposure;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    this.gl.setClearColor(PALETTE.fog, 1);
    // No MSAA: multisampling a half-float target roughly halved the frame rate on Apple GPUs (measured);
    // FXAA on the final image smooths edges for a fraction of the cost.
    const target = new WebGLRenderTarget(1, 1, { samples: 0, type: HalfFloatType });
    this.composer = new EffectComposer(this.gl, target);
    this.renderPass = new RenderPass(new Scene(), new Camera());
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), this.look.bloom, this.look.radius, this.look.threshold);
    this.composer.addPass(this.renderPass);
    // Straight after the scene, while its depth is still the read buffer's: the plain mask (off until a body needs it).
    this.composer.addPass(this.plain);
    this.composer.addPass(this.bloom);
    const output = new OutputPass();
    this.grade = {
      uLift: { value: new Vector3(...this.look.lift) }, uVignette: { value: this.look.vignette }, uContrast: { value: this.look.contrast },
      uSaturation: { value: this.look.saturation }, uTrip: { value: 0 }, uPulse: { value: 0 }, uTime: { value: 0 }, uTint: { value: new Vector3(1, 1, 1) },
    };
    Object.assign(output.uniforms, this.grade);
    // (Both readers of the scene's picture take it through the guard: one pixel past any number blacked the frame.)
    output.material.fragmentShader = guardOutput(output.material.fragmentShader
      .replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse; ' + GRADE_UNIFORMS)
      .replace('gl_FragColor = texture2D( tDiffuse, vUv );', 'gl_FragColor = texture2D( tDiffuse, vUv );' + GRADE_GLSL));
    output.material.needsUpdate = true;
    this.bloom.materialHighPassFilter.fragmentShader = guardHighPass(this.bloom.materialHighPassFilter.fragmentShader);
    this.bloom.materialHighPassFilter.needsUpdate = true;
    this.composer.addPass(output);
    // A spell's break of the screen, on the finished frame: before FXAA (its thin cracks are smoothed with the rest)
    // and before the glyphs (in the Glyph Gorge it is drawn in letters too). Off, and skipped, while no spell holds it.
    this.shatter = new ShatterPass();
    this.composer.addPass(this.shatter);
    this.fxaa = new ShaderPass(FXAAShader);
    this.composer.addPass(this.fxaa);
    // Last: the frame in text glyphs (the Glyph Gorge, Matrix vision); off while neither is on.
    this.ascii = new AsciiPass();
    this.composer.addPass(this.ascii);
    // The moon's shadow map is redrawn every shadowEvery frames (see render): a share of the shadow cost, no visible lag.
    this.gl.shadowMap.autoUpdate = false;
    this.resize(window.innerWidth, window.innerHeight);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.gl.setSize(width, height, false);
    this.composer.setSize(width, height);
    // Bloom is a soft glow: quarter resolution looks nearly the same and costs a small fraction.
    this.bloom.setSize(Math.max(1, Math.round(width / 4)), Math.max(1, Math.round(height / 4)));
    const px = this.gl.getPixelRatio();
    (this.fxaa.material.uniforms.resolution.value as Vector2).set(1 / Math.max(1, width * px), 1 / Math.max(1, height * px));
    this.ascii.setSize(width * px, height * px);
    this.shatter.setSize(width * px, height * px);
  }

  /**
   * A hold on the screen's break for a spell (SpellHost.shatter): the spell writes the cue's levels and its two world
   * points every frame and sets `done` when it is over; until then the pass draws what it says.
   */
  shatterHold(): ShatterCue {
    return this.breaks.hold();
  }

  /** This frame's break: the cues folded into one, their two points found on the screen. */
  private breakFrame(camera: Camera): void {
    const f = this.breaks.frame();
    if (!f) { this.shatter.enabled = false; return; }
    // (The camera has moved since it was last drawn: its matrices are brought up to date before anything is projected.)
    camera.updateMatrixWorld();
    _p.copy(f.lead.a).project(camera);
    const a = screenPoint(_p.x, _p.y, _p.z);
    _p.copy(f.lead.b).project(camera);
    const b = screenPoint(_p.x, _p.y, _p.z);
    // How far round the points the frame breaks: a few metres of the world there, as this camera sees them (the
    // playtest of 2026-12-27: it broke the whole screen, corner to corner).
    const dist = _p.copy(f.lead.a).add(f.lead.b).multiplyScalar(0.5).distanceTo(camera.getWorldPosition(_q));
    const reach = breakReach(dist, (camera as PerspectiveCamera).fov ?? 0, (camera as PerspectiveCamera).aspect ?? 1);
    this.shatter.set(f.levels, a, b, f.lead.tint, f.lead.seed, this.shatterCheap, reach);
  }

  /** Matrix vision for `seconds` (the dokkaebi's power): the frame tears, turns to green text, and tears back. */
  matrix(seconds: number): void {
    const now = performance.now() / 1000;
    if (now >= this.matrixUntil) this.matrixFrom = now;
    this.matrixUntil = Math.max(this.matrixUntil, now + seconds);
  }

  /** Current render scale (device pixels per CSS pixel), adapted to keep frames under ~25 ms. */
  get pixelRatio(): number {
    return this.ratio;
  }

  /** Highest pixel ratio the governor may use (Quality: 1.25 on High, 0.9 on Low). */
  private maxRatio = MAX_RATIO;

  /** Lowest pixel ratio the governor may take a slow machine to (Quality: 0.8 on High, 0.6 on Low). */
  private minRatio = MIN_RATIO;
  /** The shadow map is redrawn every this many frames (Quality: 2 on High, 3 on Low). */
  shadowEvery = 2;

  /** A fixed pixel ratio (trailer capture): no governor and no Quality range, ever again on this page. */
  private locked = false;

  lockRatio(r: number): void {
    this.locked = true;
    this.minRatio = this.maxRatio = this.ratio = r;
    this.shadowEvery = 1;
    this.gl.setPixelRatio(r);
    this.composer.setPixelRatio(r);
    this.resize(this.width, this.height);
  }

  get ratioLocked(): boolean { return this.locked; }

  setMinRatio(r: number): void {
    if (this.locked) return;
    this.minRatio = r;
    // (Back up from Low to High: never left under High's floor, where the governor would not raise it on a slow machine.)
    if (this.ratio < r) {
      this.ratio = r;
      this.gl.setPixelRatio(r);
      this.composer.setPixelRatio(r);
      this.resize(this.width, this.height);
    }
  }

  setMaxRatio(r: number): void {
    if (this.locked) return;
    this.maxRatio = Math.max(this.minRatio, r);
    if (this.ratio > this.maxRatio) {
      this.ratio = this.maxRatio;
      this.gl.setPixelRatio(this.ratio);
      this.composer.setPixelRatio(this.ratio);
      this.resize(this.width, this.height);
    }
  }

  /** Smoothed frame time (ms) and whether the governor has nothing left to give (Quality Auto). */
  get frameTime(): number { return this.frameMs; }
  get atMinRatio(): boolean { return this.ratio <= this.minRatio + 1e-3; }

  /** Watches frame times and steps the resolution down when frames are slow, back up when there is headroom. */
  private govern(): void {
    if (this.locked) return;
    const now = performance.now();
    const dt = now - this.lastFrame;
    this.lastFrame = now;
    if (dt <= 0 || dt > 250) return;
    this.frameMs += (dt - this.frameMs) * 0.05;
    if (now < this.nextCheck) return;
    this.nextCheck = now + 1500;
    const cap = Math.min(window.devicePixelRatio, this.maxRatio);
    let r = this.ratio;
    if (this.frameMs > SLOW_MS && r > this.minRatio) r = Math.max(this.minRatio, r - 0.1);
    else if (this.frameMs < FAST_MS && r < cap) r = Math.min(cap, r + 0.05);
    if (Math.abs(r - this.ratio) < 0.001) return;
    this.ratio = r;
    this.gl.setPixelRatio(r);
    this.composer.setPixelRatio(r);
    this.resize(this.width, this.height);
  }

  /** Blends the grade toward a world's look over about a second (zone changes). */
  setLook(look: Look): void {
    this.target = look;
  }

  /**
   * Starts or extends a trip: the frame swirls, ripples and drifts through hues, at `strength` (0..1) for `seconds`,
   * then fades out. Overlapping trips keep the strongest.
   */
  trip(strength: number, seconds: number): void {
    const now = performance.now() / 1000;
    this.tripPeak = this.tripUntil > now ? Math.max(this.tripPeak, strength) : strength;
    this.tripUntil = Math.max(this.tripUntil, now + seconds);
  }

  /** Current trip level, 0..1 (sound and HUD can follow it). */
  get tripAmount(): number {
    return this.tripLevel;
  }

  /**
   * A hit pulse: a short radial RGB split and brightness lift at `strength` (0..1) that decays over ~0.25 s (bursts,
   * reactions, boss kills). Overlapping pulses keep the strongest.
   */
  pulse(strength: number): void {
    this.pulseLevel = Math.min(1, Math.max(this.pulseLevel, strength));
  }

  /** Current pulse level, 0..1. */
  get pulseAmount(): number {
    return this.pulseLevel;
  }

  private blendLook(dt: number): void {
    const k = 1 - Math.exp(-dt * (this.target.rate ?? 2.5));
    const l = this.look;
    const t = this.target;
    l.bloom += (t.bloom - l.bloom) * k;
    l.radius += (t.radius - l.radius) * k;
    l.threshold += (t.threshold - l.threshold) * k;
    l.saturation += (t.saturation - l.saturation) * k;
    l.contrast += (t.contrast - l.contrast) * k;
    l.vignette += (t.vignette - l.vignette) * k;
    l.exposure += (t.exposure - l.exposure) * k;
    for (let i = 0; i < 3; i++) l.lift[i] += (t.lift[i] - l.lift[i]) * k;
    const tint = (l.tint ??= [1, 1, 1]);
    for (let i = 0; i < 3; i++) tint[i] += ((t.tint?.[i] ?? 1) - tint[i]) * k;
    (this.grade.uTint.value as Vector3).set(tint[0], tint[1], tint[2]);
    const was = l.ascii ?? 0;
    l.ascii = was + ((t.ascii ?? 0) - was) * k;
    this.bloom.strength = l.bloom;
    this.bloom.radius = l.radius;
    this.bloom.threshold = l.threshold;
    this.gl.toneMappingExposure = l.exposure;
    (this.grade.uLift.value as Vector3).set(l.lift[0], l.lift[1], l.lift[2]);
    this.grade.uSaturation.value = l.saturation;
    this.grade.uContrast.value = l.contrast;
    this.grade.uVignette.value = l.vignette;
    const now = performance.now() / 1000;
    const want = now < this.tripUntil ? this.tripPeak : 0;
    // Trips come on fast and leave slowly.
    this.tripLevel += (want - this.tripLevel) * (1 - Math.exp(-dt * (want > this.tripLevel ? 4 : 0.8)));
    if (this.tripLevel < 0.002 && want === 0) this.tripLevel = 0;
    this.grade.uTrip.value = this.tripLevel;
    // The pulse is gone (5 %) a quarter of a second after the hit.
    this.pulseLevel *= Math.exp(-dt * 12);
    if (this.pulseLevel < 0.004) this.pulseLevel = 0;
    this.grade.uPulse.value = this.pulseLevel;
    this.grade.uTime.value = now % 1000;
    // Text: the place's own (eased in with a tear as it comes and goes) and Matrix vision over it.
    const m = matrixState(now, this.matrixFrom, this.matrixUntil);
    const placeTear = l.ascii > 0.02 && l.ascii < 0.9 ? 0.8 : 0;
    const textMix = Math.max(l.ascii > 0.5 ? 1 : l.ascii * 2 * (l.ascii > 0.02 ? 1 : 0), m.ascii);
    // (A glyph's cell the reels' size, in whole device pixels whatever the render scale: AsciiPass TEXT_CELL.)
    this.ascii.set(textMix, m.green, Math.max(m.tear, placeTear), now % 1000, textCell(this.gl.getPixelRatio()));
  }

  get aspect(): number {
    return this.width / this.height;
  }

  /**
   * The bodies drawn normally where the frame is text (Dg-6zsGzvl-'s people): `plainMask.add(root, { amount, from?,
   * reach? })` returns the call that takes the body off again. See PlainMask.
   */
  get plainMask(): PlainMask {
    return this.plain.mask;
  }

  /** How far the text world's own colours are drained (0..1): the typos are about (AsciiPass.setDrain). */
  setTextDrain(drain: number): void {
    this.ascii.setDrain(drain);
  }

  /** The plain mask's resolution by Quality level: half the frame's on High, a quarter on Low (PLAIN_SCALE). */
  setMaskQuality(level: 'high' | 'low'): void {
    this.plain.setScale(PLAIN_SCALE[level]);
  }

  /** Plain bodies cut out by their own outline (true) instead of by whole glyph cells (false, the default): AsciiPass.setOutline. */
  setPlainOutline(on: boolean): void {
    this.ascii.setOutline(on);
  }

  /**
   * Marked bodies (plainMask) drawn as characters like the rest of the text world (true, the default), or as the
   * scene's own pixels, lifted (false: the reel's people in full colour, cut out as setPlainOutline says).
   */
  setPlainText(on: boolean): void {
    this.ascii.setPlainText(on);
  }

  render(scene: Scene, camera: Camera): void {
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    const prevWind = WIND.value;
    WIND.value = performance.now() / 1000;
    this.blendLook(Math.min(0.1, Math.max(0, WIND.value - prevWind)));
    this.breakFrame(camera);
    this.govern();
    // Plain bodies: masked only while the frame is text and one of them is in view. The first time, the composer's
    // two buffers take a depth texture for the mask to read (until then they are exactly as they always were).
    const plain = this.plain.prepare(camera, this.plainOn && this.ascii.enabled);
    if (plain) { readableDepth(this.composer.renderTarget1); readableDepth(this.composer.renderTarget2); }
    this.ascii.setMask(plain ? this.plain.texture : null);
    this.ascii.setSpill(plain && this.plain.spill);
    if (this.frameIndex++ % this.shadowEvery === 0) this.gl.shadowMap.needsUpdate = true;
    this.composer.render();
  }
}
