/**
 * Big Gerald's effects (the octopus boss, the playtest of 2026-11-14): the ink he jets, a billowing dark cloud that hangs
 * in the water and thins away, and the whirlpool he spins up, a spiral turning on the ground under him.
 */
import {
  AdditiveBlending, CircleGeometry, Color, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh,
  Mesh, NormalBlending, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, type Vector3,
} from 'three';

/**
 * Where Big Gerald's siphon is (world): low on his mantle, out on the side toward `toward` (the ink comes out of him
 * there, not from inside his middle: the playtest of 2026-11-28).
 */
/** (`height`: the body model's, not the hitbox's: review 2026-11-29.) */
export function siphonAt(body: { x: number; y: number; z: number }, height: number, radius: number, toward: { x: number; z: number }): { x: number; y: number; z: number } {
  const dx = toward.x - body.x, dz = toward.z - body.z, l = Math.hypot(dx, dz) || 1;
  return { x: body.x + (dx / l) * radius * 0.6, y: body.y + height * 0.3, z: body.z + (dz / l) * radius * 0.6 };
}

const PUFFS = 240;
const GROW = 0.6;
const HANG = 2.0;
const THIN = 1.6;

/**
 * Ink as smoke (the playtest of 2026-11-28: the canvas puffs read as flat cut-out splats, "cropped ... as if it was an
 * image"): camera-facing quads, each a soft round density broken up by moving noise, falling off to nothing well
 * inside its square, deep violet-black with a faint sheen lit from above, fogged like the water round it.
 */
const INK_VERT = /* glsl */ `
attribute vec3 aOffset;
attribute vec4 aPuff; // size, opacity, seed, rotation
varying vec2 vUv;
varying float vOpacity;
varying float vSeed;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vOpacity = aPuff.y;
  vSeed = aPuff.z;
  vec4 mvPosition = modelViewMatrix * vec4(aOffset, 1.0);
  float c = cos(aPuff.w), s = sin(aPuff.w);
  vec2 q = position.xy * aPuff.x;
  mvPosition.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const INK_FRAG = /* glsl */ `
varying vec2 vUv;
varying float vOpacity;
varying float vSeed;
uniform float uTime;
#include <fog_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float n = fbm(p * 2.2 + vec2(vSeed * 13.0, vSeed * 7.0) + vec2(uTime * 0.15, -uTime * 0.1));
  // Soft and round, the noise eating into its edge: nothing at all past ~0.9 of the square.
  float d = smoothstep(0.92, 0.05, r + (n - 0.5) * 0.55);
  float a = pow(d, 1.25) * vOpacity;
  if (a < 0.003) discard;
  vec3 deep = vec3(0.035, 0.012, 0.075), sheen = vec3(0.20, 0.11, 0.36);
  vec3 col = mix(deep, sheen, clamp(p.y * 0.5 + 0.3, 0.0, 1.0) * (1.0 - d) * 0.8 + n * 0.12);
  gl_FragColor = vec4(col, a);
  // (Half the water's fog: full fog turned a dark cloud the colour of the water round it, and it vanished.)
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor * 0.5);
  #endif
}
`;

interface Puff { delay: number; age: number; size: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; rot: number; spin: number; floor: number; live: boolean; seed: number; scale: number; opacity: number }

/** A pool of ink puffs: `jetTo` sprays a burst from a siphon at a target, `update` swells, drifts and thins them. */
export class InkClouds {
  readonly group = new Group();
  private readonly puffs: Puff[] = [];
  private next = 0;
  private readonly mesh: InstancedMesh;
  private readonly offsets: InstancedBufferAttribute;
  private readonly params: InstancedBufferAttribute;
  private readonly mat: ShaderMaterial;

  constructor() {
    const geo = new InstancedBufferGeometry();
    const plane = new PlaneGeometry(1, 1);
    geo.index = plane.index;
    geo.setAttribute('position', plane.getAttribute('position'));
    geo.setAttribute('uv', plane.getAttribute('uv'));
    this.offsets = new InstancedBufferAttribute(new Float32Array(PUFFS * 3), 3);
    this.params = new InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4);
    this.offsets.setUsage(DynamicDrawUsage); this.params.setUsage(DynamicDrawUsage);
    geo.setAttribute('aOffset', this.offsets);
    geo.setAttribute('aPuff', this.params);
    this.mat = new ShaderMaterial({
      vertexShader: INK_VERT, fragmentShader: INK_FRAG, transparent: true, depthWrite: false, blending: NormalBlending, fog: true,
      uniforms: UniformsUtils.merge([UniformsLib.fog, { uTime: { value: 0 } }]),
    });
    this.mesh = new InstancedMesh(geo, this.mat, PUFFS);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 3;
    this.group.add(this.mesh);
    for (let i = 0; i < PUFFS; i++) this.puffs.push({ delay: 0, age: 0, size: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rot: i * 2.39, spin: 0, floor: -Infinity, live: false, seed: Math.random(), scale: 0, opacity: 0 });
  }

  /**
   * A jet of ink from `from` (the siphon) at `to`, `half` radians wide, carrying on a little past it: small dense puffs
   * at the siphon, swelling as they go, each kept clear of the floor at `floorY`.
   */
  jetTo(from: Vector3, to: Vector3, half: number, floorY = -Infinity): void {
    const n = 64;
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / len, uy = dy / len, uz = dz / len;
    // Two directions square to the jet, for its spread.
    let sx = -uz, sz = ux;
    const sy = 0;
    const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
    const tx = uy * sz - uz * sy, ty = uz * sx - ux * sz, tz = ux * sy - uy * sx;
    for (let i = 0; i < n; i++) {
      const p = this.puffs[this.next];
      this.next = (this.next + 1) % PUFFS;
      const f = (i / (n - 1)) * 1.2 * (0.9 + Math.random() * 0.2);
      const d = len * f;
      const spread = Math.tan(half) * d * 0.7;
      const a = Math.random() * Math.PI * 2, r = spread * Math.sqrt(Math.random());
      const ox = sx * Math.cos(a) * r + tx * Math.sin(a) * r, oy = sy * Math.cos(a) * r + ty * Math.sin(a) * r, oz = sz * Math.cos(a) * r + tz * Math.sin(a) * r;
      p.size = 1.1 + f * 2.6 + Math.random() * 0.9;
      p.floor = floorY + p.size * 0.45;
      p.x = from.x + ux * d + ox; p.y = Math.max(p.floor, from.y + uy * d + oy); p.z = from.z + uz * d + oz;
      // (Out along the jet: the puffs at the siphon first, as if it were sprayed.)
      p.delay = d / 22;
      p.age = 0;
      const push = 2.4 * (1 - Math.min(1, f));
      p.vx = ux * push + ox * 0.3; p.vy = uy * push + 0.2 + Math.random() * 0.25; p.vz = uz * push + oz * 0.3;
      p.spin = (Math.random() - 0.5) * 0.5;
      p.seed = Math.random();
      p.live = true;
      p.scale = 0; p.opacity = 0;
    }
  }

  /** The puffs out now (tests): where, how big, and how long before each shows. */
  live(): Array<{ x: number; y: number; z: number; size: number; delay: number }> {
    return this.puffs.filter((p) => p.live).map((p) => ({ x: p.x, y: p.y, z: p.z, size: p.size, delay: p.delay }));
  }

  update(dt: number): void {
    this.mat.uniforms.uTime.value += dt;
    let k = 0;
    const o = this.offsets.array as Float32Array, q = this.params.array as Float32Array;
    for (const p of this.puffs) {
      if (!p.live) continue;
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.age += dt;
      const t = p.age;
      if (t > GROW + HANG + THIN) { p.live = false; continue; }
      const grow = Math.min(1, t / GROW);
      // Billows: swells fast, keeps spreading slowly while it hangs and thins.
      p.scale = (0.35 + 0.65 * (1 - (1 - grow) ** 3)) * (1 + 0.22 * Math.max(0, t - GROW));
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.y = Math.max(p.floor + (p.scale - 1) * p.size * 0.45, p.y);
      p.vx *= 1 - dt * 1.8; p.vy *= 1 - dt * 1.2; p.vz *= 1 - dt * 1.8;
      p.rot += dt * p.spin;
      p.opacity = 0.95 * Math.min(1, t / 0.1) * (t > GROW + HANG ? 1 - (t - GROW - HANG) / THIN : 1);
      o[k * 3] = p.x; o[k * 3 + 1] = p.y; o[k * 3 + 2] = p.z;
      q[k * 4] = p.size * p.scale; q[k * 4 + 1] = p.opacity; q[k * 4 + 2] = p.seed; q[k * 4 + 3] = p.rot;
      k++;
    }
    this.mesh.count = k;
    if (k) { this.offsets.needsUpdate = true; this.params.needsUpdate = true; }
  }
}

const SWIRL_FRAG = /* glsl */ `
varying vec2 vUv;
uniform float uTime;
uniform float uFade;
uniform vec3 uColor;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float a = atan(p.y, p.x);
  float arms = smoothstep(0.15, 1.0, sin(a * 4.0 + r * 11.0 - uTime * 7.0));
  float edge = smoothstep(1.0, 0.75, r) * smoothstep(0.0, 0.2, r);
  float eye = 1.0 - smoothstep(0.0, 0.28, r);
  float alpha = (arms * edge * 0.55 + eye * 0.5) * uFade;
  gl_FragColor = vec4(uColor * (0.5 + arms * 0.9 + eye), alpha);
}
`;
const SWIRL_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

/** The whirlpool's spiral on the ground, `radius` metres: `update(dt, fade)` turns it; fade 0..1. */
export function swirlDisc(radius: number, color: number): { mesh: Mesh; update(dt: number, fade: number): void; dispose(): void } {
  const mat = new ShaderMaterial({
    vertexShader: SWIRL_VERT, fragmentShader: SWIRL_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    uniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uColor: { value: new Color(color) } },
  });
  const geo = new CircleGeometry(radius, 64);
  geo.rotateX(-Math.PI / 2);
  const mesh = new Mesh(geo, mat);
  mesh.renderOrder = 2;
  return {
    mesh,
    update(dt, fade) { mat.uniforms.uTime.value += dt; mat.uniforms.uFade.value = fade; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
