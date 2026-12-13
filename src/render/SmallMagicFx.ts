/**
 * What round 10's spells draw (the Small Magic reels; combat/SmallMagic.ts runs them): glowing orbs (Azure Pull's blue,
 * Hollow's purple, Zenith's sun, Gather's black bead), Crimson Domain's slashes and its red-black dome, Gather's beam
 * and its rocks, the Thunder Spear, and the Rift's tear in the air that shows where it leads.
 */
import {
  AdditiveBlending, BackSide, NormalBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, HalfFloatType,
  IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera,
  PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, WebGLRenderTarget, type Material,
} from 'three';

const SPHERE = new SphereGeometry(1, 24, 16);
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

/** Crimson Domain's cuts: thin bright lines across the air that flash and fade (one draw for all of them). */
export class Slashes {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly t: number[];
  private readonly life: number[];
  private next = 0;

  constructor(name: string, color: number, readonly count = 32, width = 0.07) {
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
        w[v] = w[v + 1] = k === 1 ? 1 : 0.08;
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
  }

  /** A cut from `a` to `b`, gone in `life` seconds. */
  cut(a: Vector3, b: Vector3, life = 0.3): void {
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
  }

  /** Cuts still showing. */
  get live(): number { return this.t.filter((t, i) => t < this.life[i]).length; }

  update(dt: number): void {
    const a = this.mesh.geometry.attributes.aA.array as Float32Array;
    for (let s = 0; s < this.count; s++) {
      this.t[s] += dt;
      const k = Math.max(0, 1 - this.t[s] / this.life[s]);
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

  constructor(name: string, readonly count: number) {
    this.mesh = new InstancedMesh(new IcosahedronGeometry(0.5, 0), new MeshStandardMaterial({
      color: 0x5e5044, roughness: 0.95, metalness: 0, flatShading: true, emissive: 0xff5a14, emissiveIntensity: 0,
    }), count);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    for (let i = 0; i < count; i++) this.place(i, new Vector3(0, -1e4, 0), new Vector3(0, 0, 0), 0);
  }

  place(i: number, at: Vector3, spin: Vector3, size: number): void {
    this.q.setFromAxisAngle(spin.lengthSq() > 1e-9 ? spin.clone().normalize() : new Vector3(0, 1, 0), spin.length());
    this.m.compose(at, this.q, new Vector3(size * 1.2, size * 0.85, size));
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.instanceMatrix.needsUpdate = true;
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
