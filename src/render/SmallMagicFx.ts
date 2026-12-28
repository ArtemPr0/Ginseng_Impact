/**
 * What round 10's spells draw (the Small Magic reels; combat/SmallMagic.ts runs them): glowing orbs (Azure Pull's blue,
 * Hollow's purple, Zenith's sun, Gather's black bead), Crimson Domain's slashes and its red-black dome, Gather's beam
 * and its rocks, the Thunder Spear, and the Rift's tear in the air that shows where it leads. Round 11 adds the plates
 * of turf Worldbreaker tears up (Slabs) and the glowing gash Convergence leaves along the ground (Scars); the cracks
 * in the air before Sir Aldric's fists are Slashes that hold.
 */
import {
  AdditiveBlending, BackSide, NormalBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Euler, Group, HalfFloatType,
  IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera,
  PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, WebGLRenderTarget, type ColorRepresentation, type Material,
} from 'three';

const SPHERE = new SphereGeometry(1, 24, 16);
const SPHERE_FINE = new SphereGeometry(1, 48, 32);
const CARD = new PlaneGeometry(1, 1);
const HALF = new SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
const TORUS = new TorusGeometry(1, 0.035, 6, 56);
const TUBE = new CylinderGeometry(1, 1, 1, 14, 1, true);
const WHITE = new Color(0xffffff);

function glow(color: number, opacity: number): MeshBasicMaterial {
  return new MeshBasicMaterial({ color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, fog: false });
}

/** A glowing orb (unit radius; scale its group): a core, a shell of its colour, a halo, rings turning round it. */
export class GlowOrb {
  readonly group = new Group();
  private readonly rings: Mesh[] = [];
  private readonly mats: Material[] = [];
  readonly shell: MeshBasicMaterial;

  constructor(name: string, color: number, o: { core?: number; rings?: number; shell?: number; halo?: number } = {}) {
    this.group.name = name;
    const coreMat = new MeshBasicMaterial({ color: o.core ?? 0xffffff, fog: false });
    const core = new Mesh(SPHERE, coreMat);
    core.scale.setScalar(0.5);
    this.shell = glow(color, o.shell ?? 0.5);
    const shell = new Mesh(SPHERE, this.shell);
    const haloMat = glow(color, o.halo ?? 0.16);
    const halo = new Mesh(SPHERE, haloMat);
    halo.scale.setScalar(1.7);
    this.group.add(core, shell, halo);
    this.mats.push(coreMat, this.shell, haloMat);
    const ringMat = glow(new Color(color).lerp(WHITE, 0.45).getHex(), 0.75);
    this.mats.push(ringMat);
    for (let i = 0; i < (o.rings ?? 3); i++) {
      const r = new Mesh(TORUS, ringMat);
      r.rotation.set(i * 1.1, i * 0.7, 0);
      r.scale.setScalar(1.2 + i * 0.2);
      this.rings.push(r);
      this.group.add(r);
    }
    for (const m of [core, shell, halo, ...this.rings]) m.renderOrder = 5;
  }

  update(dt: number): void {
    this.rings.forEach((r, i) => { r.rotation.x += dt * (2.4 + i * 1.3); r.rotation.y += dt * (1.6 + i * 0.8); });
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of this.mats) m.dispose();
  }
}

const SUN_NOISE = /* glsl */ `
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
      mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float a = 0.5;
    float s = 0.0;
    for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
    return s;
  }`;

/** How many sun radii the corona's card reaches from the middle. */
const CORONA = 3.2;

/**
 * Zenith's sun (unit radius; scale its group): a ball whose surface boils (bright cells with dark lanes between
 * them, drifting), hottest at its limb, in a corona of streamers on a card that faces the camera. `burst(u)` is its
 * end: it swells into a fireball and is gone.
 *
 * (The playtest of 2026-12-26: "the sun spell doesn't look realistic". It was a GlowOrb: a white ball in two
 * see-through ones, which drew as flat orange discs with their edges showing.)
 */
export class ZenithSun {
  readonly group = new Group();
  private readonly surface: ShaderMaterial;
  private readonly corona: ShaderMaterial;

  constructor(name: string) {
    this.group.name = name;
    this.surface = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uFade: { value: 1 } },
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        varying vec3 vN;
        varying vec3 vView;
        void main() {
          vPos = position;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vView = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uFade;
        varying vec3 vPos;
        varying vec3 vN;
        varying vec3 vView;
        ${SUN_NOISE}
        void main() {
          vec3 p = normalize(vPos);
          float t = uTime;
          // The boil: big slow swells, warped, with fine bright cells across them and dark lanes between.
          vec3 q = p * 3.4 + vec3(0.0, t * 0.16, t * 0.1);
          float swell = fbm(q + fbm(q * 1.7 + t * 0.22) * 1.5);
          // (Fine grain: at nine cells round it the surface read as blotches, a cheese.)
          float cells = fbm(p * 17.0 + swell * 2.6 + vec3(t * 0.6, 0.0, -t * 0.4));
          float lanes = smoothstep(0.3, 0.46, abs(noise(p * 11.0 + swell * 1.5 + vec3(0.0, t * 0.25, 0.0)) - 0.5) + 0.4 * cells);
          float heat = clamp(0.16 + 1.0 * swell + 0.95 * (cells - 0.5), 0.0, 1.3) * (0.5 + 0.5 * lanes);
          vec3 col = mix(vec3(0.62, 0.07, 0.0), vec3(1.0, 0.34, 0.02), smoothstep(0.1, 0.45, heat));
          col = mix(col, vec3(1.0, 0.72, 0.16), smoothstep(0.4, 0.75, heat));
          col = mix(col, vec3(1.0, 0.95, 0.72), smoothstep(0.75, 1.1, heat));
          float ndv = clamp(dot(normalize(vN), normalize(vView)), 0.0, 1.0);
          float limb = pow(1.0 - ndv, 2.2);
          col = col * (0.85 + 0.55 * heat) + vec3(1.0, 0.5, 0.1) * limb * 1.3;
          gl_FragColor = vec4(col * uFade, uFade);
        }`,
    });
    const surface = new Mesh(SPHERE_FINE, this.surface);
    surface.name = 'sun-surface';
    this.corona = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uFade: { value: 1 } },
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          // A card that faces the camera, as many sun radii across as the corona reaches (the group's own scale).
          vAt = (uv - 0.5) * 2.0 * ${CORONA.toFixed(1)};
          vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          mv.xy += vAt * length(modelMatrix[0].xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uFade;
        varying vec2 vAt;
        ${SUN_NOISE}
        void main() {
          float r = length(vAt);
          vec2 dir = vAt / max(r, 0.0001);
          // Streamers: brighter along some bearings than others, slowly changing, reaching further where bright.
          float ray = fbm(vec3(dir * 2.4, uTime * 0.25)) * 0.65 + fbm(vec3(dir * 7.0, uTime * 0.5 + 3.0)) * 0.35;
          float reach = 0.75 + 2.2 * ray * ray;
          float glow = exp(-max(r - 0.9, 0.0) * 3.4 / reach);
          float edge = 1.0 - smoothstep(${(CORONA * 0.55).toFixed(2)}, ${CORONA.toFixed(1)}, r);
          float a = glow * edge * (0.35 + 0.65 * ray);
          vec3 col = mix(vec3(1.0, 0.3, 0.04), vec3(1.0, 0.8, 0.42), glow * glow);
          gl_FragColor = vec4(col * a * uFade * 0.9, 1.0);
        }`,
    });
    const corona = new Mesh(CARD, this.corona);
    corona.name = 'sun-corona';
    corona.frustumCulled = false;
    surface.renderOrder = 5;
    corona.renderOrder = 6;
    this.group.add(surface, corona);
  }

  update(dt: number): void {
    this.surface.uniforms.uTime.value += dt;
    this.corona.uniforms.uTime.value += dt;
  }

  /** Its end, `u` 0..1 along: the ball gives way to its own fire, which thins out to nothing (the caller swells the group). */
  burst(u: number): void {
    if (!this.surface.transparent) {
      this.surface.transparent = true; this.surface.depthWrite = false; this.surface.blending = AdditiveBlending;
      this.surface.needsUpdate = true;
    }
    const k = Math.max(0, 1 - u);
    this.surface.uniforms.uFade.value = k * k;
    this.corona.uniforms.uFade.value = k;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.surface.dispose();
    this.corona.dispose();
  }
}

/** A see-through dome of `color` round a spot (Crimson Domain's red-black world; Zenith's fire dome is `fireDome`). */
export function domeOf(name: string, color: number, inside: boolean): Mesh<SphereGeometry, MeshBasicMaterial> {
  const m = new Mesh(inside ? SPHERE : HALF, new MeshBasicMaterial({
    color, transparent: true, opacity: 0, depthWrite: false, fog: false,
    side: inside ? BackSide : DoubleSide, blending: inside ? NormalBlending : AdditiveBlending,
  }));
  m.name = name;
  m.renderOrder = inside ? 1 : 5;
  m.frustumCulled = false;
  return m;
}

/** A glowing tube from the ground up (Gather's beam): unit height and radius, scaled. */
export function beamOf(name: string, color: number): Mesh<CylinderGeometry, MeshBasicMaterial> {
  const m = new Mesh(TUBE, glow(color, 0.55));
  m.name = name;
  m.renderOrder = 5;
  return m;
}

/**
 * The light inside Gather's ball of rock (unit radius; scale it): a plain solid ball of its colour. Solid, so the bead
 * and the beam behind it are hidden and a gap between two rocks shows light, never the sky.
 */
export function emberOf(name: string, color: number): Mesh<SphereGeometry, MeshBasicMaterial> {
  const m = new Mesh(SPHERE, new MeshBasicMaterial({ color, fog: false }));
  m.name = name;
  return m;
}

/** The Thunder Spear: a white core in a blue-white glow, 2.4 m long along its local +y. */
export function spearOf(): Group {
  const g = new Group();
  g.name = 'thunder-spear';
  const core = new Mesh(TUBE, new MeshBasicMaterial({ color: 0xffffff, fog: false }));
  core.scale.set(0.035, 2.4, 0.035);
  const glowM = new Mesh(TUBE, glow(0x9fd8ff, 0.6));
  glowM.scale.set(0.12, 2.6, 0.12);
  const tip = new Mesh(SPHERE, glow(0xdff2ff, 0.9));
  tip.scale.set(0.12, 0.35, 0.12);
  tip.position.y = 1.25;
  g.add(core, glowM, tip);
  return g;
}

export function disposeGroup(g: Group | Mesh): void {
  g.removeFromParent();
  g.traverse((o) => { const m = (o as Mesh).material as Material | Material[] | undefined; if (m) for (const x of Array.isArray(m) ? m : [m]) x.dispose(); });
}

// --- slashes ----------------------------------------------------------------------------------------------------------

const SLASH_VERT = /* glsl */ `
attribute vec3 aDir;
attribute float aSide;
attribute float aW;
attribute float aA;
varying float vSide;
varying float vA;
uniform float uWidth;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 d = normalize((modelViewMatrix * vec4(aDir, 0.0)).xyz + 1e-5);
  vec3 side = normalize(cross(d, normalize(-mv.xyz)) + 1e-5);
  mv.xyz += side * aSide * uWidth * aW;
  vSide = aSide;
  vA = aA;
  gl_Position = projectionMatrix * mv;
}`;
const SLASH_FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vSide;
varying float vA;
void main() {
  float x = abs(vSide);
  float core = smoothstep(0.5, 0.0, x);
  vec3 c = mix(uColor, vec3(2.2, 1.9, 1.8), core);
  gl_FragColor = vec4(c * (1.0 - x) * vA, 1.0);
}`;

/**
 * Crimson Domain's cuts: thin bright lines across the air that flash and fade (one draw for all of them). A cut may
 * also hold before it fades: Worldbreaker's cracks in the air stay, whole, until the blow.
 */
export class Slashes {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly t: number[];
  private readonly life: number[];
  private readonly hold: number[];
  private next = 0;

  /** `ends`: how wide a cut is at its two ends, as a share of its middle (a sliver by default; 1 keeps it a line). */
  constructor(name: string, color: number, readonly count = 32, width = 0.07, ends = 0.08) {
    const n = count * 6;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aDir', new BufferAttribute(new Float32Array(n * 3), 3));
    const side = new Float32Array(n), w = new Float32Array(n);
    const idx: number[] = [];
    for (let s = 0; s < count; s++) {
      for (let k = 0; k < 3; k++) {
        const v = s * 6 + k * 2;
        side[v] = -1; side[v + 1] = 1;
        w[v] = w[v + 1] = k === 1 ? 1 : ends;
        if (k < 2) idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
    g.setAttribute('aSide', new BufferAttribute(side, 1));
    g.setAttribute('aW', new BufferAttribute(w, 1));
    g.setAttribute('aA', new BufferAttribute(new Float32Array(n), 1));
    g.setIndex(idx);
    this.mesh = new Mesh(g, new ShaderMaterial({
      vertexShader: SLASH_VERT, fragmentShader: SLASH_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending,
      side: DoubleSide, uniforms: { uColor: { value: new Color(color).multiplyScalar(1.4) }, uWidth: { value: width } },
    }));
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.t = new Array(count).fill(1);
    this.life = new Array(count).fill(1);
    this.hold = new Array(count).fill(0);
  }

  /** A cut from `a` to `b`: whole for `hold` seconds (none: it fades from its birth), then gone in `life` more. */
  cut(a: Vector3, b: Vector3, life = 0.3, hold = 0): void {
    const s = this.next++ % this.count;
    const pos = this.mesh.geometry.attributes.position.array as Float32Array;
    const dir = this.mesh.geometry.attributes.aDir.array as Float32Array;
    for (let k = 0; k < 3; k++) {
      const f = k / 2;
      for (let j = 0; j < 2; j++) {
        const v = s * 6 + k * 2 + j;
        pos[v * 3] = a.x + (b.x - a.x) * f; pos[v * 3 + 1] = a.y + (b.y - a.y) * f; pos[v * 3 + 2] = a.z + (b.z - a.z) * f;
        dir[v * 3] = b.x - a.x; dir[v * 3 + 1] = b.y - a.y; dir[v * 3 + 2] = b.z - a.z;
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.aDir.needsUpdate = true;
    this.t[s] = 0;
    this.life[s] = life;
    this.hold[s] = hold;
  }

  /** Cuts still showing. */
  get live(): number { return this.t.filter((t, i) => t < this.hold[i] + this.life[i]).length; }

  update(dt: number): void {
    const a = this.mesh.geometry.attributes.aA.array as Float32Array;
    for (let s = 0; s < this.count; s++) {
      this.t[s] += dt;
      const k = Math.max(0, 1 - Math.max(0, this.t[s] - this.hold[s]) / this.life[s]);
      const v = k > 0 ? Math.min(1, this.t[s] / 0.04) * k * k : 0;
      for (let j = 0; j < 6; j++) a[s * 6 + j] = v;
    }
    this.mesh.geometry.attributes.aA.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

// --- rocks ------------------------------------------------------------------------------------------------------------

/** Gather's rocks: up to `count` chunks of stone in one draw; they can be lit from inside as they burn. */
export class Rocks {
  readonly mesh: InstancedMesh<IcosahedronGeometry, MeshStandardMaterial>;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  /** The seam's uniforms: the ball's middle; full light inside x, none outside y (m from the middle), its strength z; its colour. */
  private readonly core = { value: new Vector3() };
  private readonly band = { value: new Vector3(0, 0, 0) };
  private readonly tint = { value: new Color(0xffffff) };

  /**
   * `seamed` (Gather's crust): the stone glows where it is nearer a point (the ball's middle) than the seam, which is
   * only down in the crevices between rocks packed round it: light from inside, seen in the cracks. Set by `seam()`.
   */
  constructor(name: string, readonly count: number, seamed = false) {
    this.mesh = new InstancedMesh(new IcosahedronGeometry(0.5, 0), new MeshStandardMaterial({
      color: 0x5e5044, roughness: 0.95, metalness: 0, flatShading: true, emissive: 0xff5a14, emissiveIntensity: 0,
    }), count);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    if (seamed) {
      this.mesh.userData.seam = { core: this.core.value, band: this.band.value };
      this.mesh.material.onBeforeCompile = (sh) => {
        sh.uniforms.uSeamCore = this.core;
        sh.uniforms.uSeamBand = this.band;
        sh.uniforms.uSeamColor = this.tint;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vSeamAt;')
          .replace('#include <project_vertex>', `#include <project_vertex>
  vec4 seamAt = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    seamAt = instanceMatrix * seamAt;
  #endif
  vSeamAt = ( modelMatrix * seamAt ).xyz;`);
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vSeamAt;\nuniform vec3 uSeamCore;\nuniform vec3 uSeamBand;\nuniform vec3 uSeamColor;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += uSeamColor * ( uSeamBand.z * ( 1.0 - smoothstep( uSeamBand.x, uSeamBand.y, distance( vSeamAt, uSeamCore ) ) ) );`);
      };
      this.mesh.material.customProgramCacheKey = () => 'rocks-seam';
    }
    for (let i = 0; i < count; i++) this.place(i, new Vector3(0, -1e4, 0), new Vector3(0, 0, 0), 0);
  }

  /** Rock `i` at `at`, turned by `spin` (an axis whose length is the angle, or a quaternion), `size` across. */
  place(i: number, at: Vector3, spin: Vector3 | Quaternion, size: number): void {
    if ((spin as Quaternion).isQuaternion) this.q.copy(spin as Quaternion);
    else {
      const v = spin as Vector3;
      this.q.setFromAxisAngle(v.lengthSq() > 1e-9 ? v.clone().normalize() : new Vector3(0, 1, 0), v.length());
    }
    this.m.compose(at, this.q, new Vector3(size * 1.2, size * 0.85, size));
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** The seam of light: round `core`, full within `inner` m of it and gone by `outer`, of `color`, `strength` bright (0: none). */
  seam(core: Vector3, inner: number, outer: number, color: ColorRepresentation, strength: number): void {
    this.core.value.copy(core);
    // (Never a band of no width: the shader's smoothstep between two equal edges is undefined.)
    this.band.value.set(inner, Math.max(outer, inner + 1e-3), strength);
    this.tint.value.set(color);
  }

  /** 0 (cold stone) to 1 (burning through). */
  burn(k: number): void { this.mesh.material.emissiveIntensity = k * 1.6; }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

// --- slabs ------------------------------------------------------------------------------------------------------------

/** The slabs' turf (the island's moss by night: 2026-12-26, lit moss stood out of the cobalt ground as a bright teal card) and the earth under it (the craters' own, BreakMaterial's `earth`). */
const TURF = 0x1b4458, EARTH = 0x4a3a2c;
const HIDDEN = new Matrix4().makeScale(0, 0, 0);
const _e = new Euler();
const _s = new Vector3();
const _k = new Vector3();
const _up = new Vector3(0, 1, 0);

/**
 * Worldbreaker's plates of ground (the quake reels): up to `count` flat boxes in one draw, moss on the top face, earth
 * on the sides and underneath, each placed with its own size, heading and tilt.
 */
export class Slabs {
  readonly mesh: InstancedMesh<BoxGeometry, MeshStandardMaterial>;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();

  constructor(name: string, readonly count: number) {
    const g = new BoxGeometry(1, 1, 1);
    // (A box's faces each have their own four corners: those whose normal points up are the turf.)
    const n = g.attributes.normal, col = new Float32Array(n.count * 3);
    const turf = new Color(TURF), earth = new Color(EARTH);
    for (let i = 0; i < n.count; i++) (n.getY(i) > 0.9 ? turf : earth).toArray(col, i * 3);
    g.setAttribute('color', new BufferAttribute(col, 3));
    this.mesh = new InstancedMesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true }), count);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, HIDDEN);
  }

  /**
   * Slab `i`: its middle at `at`, facing `yaw` (0 = +x, as the heroes'), tipped `tilt` radians up about its own width
   * and `roll` about its depth; `w` wide, `t` thick, `d` deep (metres).
   */
  place(i: number, at: Vector3, yaw: number, tilt: number, roll: number, w: number, t: number, d: number): void {
    // (The box's width lies along its x and its depth along its z: facing +x is a quarter turn about the vertical.)
    this.q.setFromEuler(_e.set(tilt, Math.PI / 2 - yaw, roll, 'YXZ'));
    this.m.compose(at, this.q, _s.set(w, t, d));
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  hide(i: number): void {
    this.mesh.setMatrixAt(i, HIDDEN);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

// --- scars ------------------------------------------------------------------------------------------------------------

export const SCAR_VERT = /* glsl */ `
attribute float aGlow;
varying vec2 vUv;
varying float vGlow;
void main() {
  vUv = uv;
  vGlow = aGlow;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
export const SCAR_FRAG = /* glsl */ `
uniform vec3 uColor;
varying vec2 vUv;
varying float vGlow;
void main() {
  // A gash of light: hot along its middle, a soft glow out to its edge, dying away toward both ends.
  vec2 d = (vUv - 0.5) * 2.0;
  // (Its length falls away from its middle to its ends so that scars laid half a length apart add up to one even line.)
  float along = 1.0 - smoothstep(0.0, 1.0, abs(d.x));
  float across = 1.0 - abs(d.y);
  float core = smoothstep(0.7, 1.0, across);
  vec3 c = mix(uColor, vec3(1.25, 1.05, 1.45), core);
  gl_FragColor = vec4(c * (across * across * 0.5 + core * 0.7) * along * vGlow, 1.0);
}`;

/** How long a new scar keeps being set back on the ground (s): the trench under it is dug a step or two after it. */
const SCAR_SEAT = 1;
/** How far over the ground a scar lies (m): clear of a trench floor that curves up to either side of it, under a hero's knees. */
const SCAR_LIFT = 0.18;

/**
 * The glowing gash Convergence leaves along the ground (the twin-orb reels): flat planes of light added over what is
 * under them, as Glow.groundGlow's pools are, all in one draw. Each glows `glow` seconds and fades over `fade` more.
 * (Drawn by a shader of its own, not the glow texture: that needs a canvas, and these are made mid-fight.)
 */
export class Scars {
  readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly at: Vector3[] = [];
  private readonly yaw: number[] = [];
  private readonly size: Array<[number, number]> = [];
  private readonly age: number[] = [];
  private readonly aGlow: InstancedBufferAttribute;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private next = 0;

  constructor(name: string, color: number, readonly count: number, private readonly glow: number, private readonly fade: number) {
    const g = new PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    this.aGlow = new InstancedBufferAttribute(new Float32Array(count), 1);
    g.setAttribute('aGlow', this.aGlow);
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      vertexShader: SCAR_VERT, fragmentShader: SCAR_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uColor: { value: new Color(color) } },
    }), count);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    for (let i = 0; i < count; i++) {
      this.at.push(new Vector3());
      this.yaw.push(0);
      this.size.push([0, 0]);
      this.age.push(Infinity);
      this.mesh.setMatrixAt(i, HIDDEN);
    }
  }

  /** A scar at `at` on the ground, `len` metres along `yaw` (0 = +x) and `wide` across (the oldest gives up its place). */
  add(at: Vector3, yaw: number, len: number, wide: number): void {
    const i = this.next++ % this.count;
    this.at[i].copy(at);
    this.yaw[i] = yaw;
    this.size[i] = [len, wide];
    this.age[i] = 0;
    this.seat(i, at.y);
  }

  private seat(i: number, ground: number): void {
    const p = this.at[i];
    p.y = ground;
    // (The plane's length lies along its x: turned about the vertical so that x points along the heading.)
    this.q.setFromAxisAngle(_up, -this.yaw[i]);
    this.m.compose(_s.set(p.x, ground + SCAR_LIFT, p.z), this.q, _k.set(this.size[i][0], 1, this.size[i][1]));
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Scars still glowing. */
  get live(): number { return this.age.filter((a) => a < this.glow + this.fade).length; }

  /** `heightAt`: the ground under (x, z) for something at height y; a scar younger than a second is set back on it. */
  update(dt: number, heightAt?: (x: number, z: number, y: number) => number): void {
    const a = this.aGlow.array as Float32Array;
    for (let i = 0; i < this.count; i++) {
      const was = this.age[i];
      if (was === Infinity) continue;
      const t = (this.age[i] = was + dt);
      if (heightAt && was < SCAR_SEAT) this.seat(i, heightAt(this.at[i].x, this.at[i].z, this.at[i].y + 1));
      if (t >= this.glow + this.fade) {
        a[i] = 0;
        this.age[i] = Infinity;
        this.mesh.setMatrixAt(i, HIDDEN);
        this.mesh.instanceMatrix.needsUpdate = true;
        continue;
      }
      a[i] = Math.min(1, t / 0.12) * (t <= this.glow ? 1 : 1 - (t - this.glow) / this.fade);
    }
    this.aGlow.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

// --- the rift ---------------------------------------------------------------------------------------------------------

const RIFT_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RIFT_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tView;
uniform float uHas;
uniform float uTime;
uniform float uOpen;
float hash(float n) { return fract(sin(n) * 43758.5453); }
float noise(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main() {
  float y = vUv.y;
  // The tear: widest at its middle, to a point at each end, its edge jagged and crawling.
  float w = 0.46 * pow(max(sin(3.14159 * y), 0.0), 0.8) * uOpen;
  w += (noise(y * 34.0 + uTime * 7.0) - 0.5) * 0.07 * uOpen;
  float edge = w - abs(vUv.x - 0.5);
  if (edge < -0.045) discard;
  float rim = 1.0 - smoothstep(0.0, 0.045, abs(edge));
  float inside = step(0.0, edge);
  vec3 view = uHas > 0.5 ? texture2D(tView, vUv).rgb
    : mix(vec3(0.04, 0.06, 0.18), vec3(0.35, 0.55, 1.0), 0.5 + 0.5 * sin(y * 18.0 + uTime * 3.0)) * 0.5;
  float flick = 0.7 + 0.6 * noise(y * 70.0 + uTime * 40.0);
  vec3 col = view * inside * (1.0 - rim) + vec3(1.3, 1.45, 1.8) * rim * flick;
  gl_FragColor = vec4(col, max(inside, rim));
}`;

/** The Rift (Dgnxo3hu1f4): a tall jagged tear in the air with a white-hot rim, showing what `cam` sees. */
export class RiftFx {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly target: WebGLRenderTarget;
  readonly cam: PerspectiveCamera;

  constructor(name: string, readonly width: number, readonly height: number) {
    this.target = new WebGLRenderTarget(256, Math.round((256 * height) / width), { type: HalfFloatType });
    this.cam = new PerspectiveCamera(60, width / height, 0.1, 500);
    this.mesh = new Mesh(new PlaneGeometry(width, height), new ShaderMaterial({
      vertexShader: RIFT_VERT, fragmentShader: RIFT_FRAG, transparent: true, side: DoubleSide, depthWrite: true,
      uniforms: { tView: { value: this.target.texture }, uHas: { value: 0 }, uTime: { value: 0 }, uOpen: { value: 0 } },
    }));
    this.mesh.name = name;
    this.mesh.renderOrder = 4;
  }

  set open(k: number) { this.mesh.material.uniforms.uOpen.value = k; }
  get open(): number { return this.mesh.material.uniforms.uOpen.value as number; }
  set seen(on: boolean) { this.mesh.material.uniforms.uHas.value = on ? 1 : 0; }

  update(dt: number): void { this.mesh.material.uniforms.uTime.value += dt; }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.target.dispose();
  }
}
