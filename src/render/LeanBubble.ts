import { AdditiveBlending, Group, IcosahedronGeometry, Mesh, ShaderMaterial, type Sprite } from 'three';
import { glowSprite } from './Glow';
import { WIND } from './Materials';

/**
 * What a bubble is of: the swirl's dark and bright, its rim's light, the streak in it, how much of it is dark crust
 * (0 none), how solid it is, and its shine and glow. Moonsap, or magma (the Star Sea's lava blobs: orange fire under
 * plates of cooling crust that turn slowly round it).
 */
const BUBBLE_LOOKS = {
  lean: { dark: [0.3, 0.04, 0.62], bright: [0.85, 0.4, 1.0], rim: [0.95, 0.8, 1.0], streak: [0.5, 0.15, 0.8], crust: 0, alpha: 0.84, shine: 0xf2e6ff, glow: 0x9b3dff },
  magma: { dark: [0.9, 0.1, 0.01], bright: [1.5, 0.4, 0.05], rim: [0.6, 0.16, 0.03], streak: [0.5, 0.2, 0.04], crust: 1, alpha: 1, shine: 0xffd9a0, glow: 0xff5a10 },
} as const;
export type BubbleLook = keyof typeof BUBBLE_LOOKS;
const v3 = (c: readonly number[]): string => `vec3(${c.map((n) => n.toFixed(3)).join(', ')})`;

/**
 * A bubble of lean that has come alive (the mobs in the kingdom's cups): a wobbling sphere of glossy purple, its
 * colours swirling, a bright rim where it curves away and a highlight on top. It squashes when it lands and
 * stretches as it leaps, flashes white when hit and pops when it dies. `group` sits on the ground at its feet.
 */
export class LeanBubble {
  readonly group = new Group();
  private readonly body: Mesh;
  private readonly mat: ShaderMaterial;
  private readonly shine: Sprite;
  private pop = -1;

  constructor(private readonly r: number, look: BubbleLook = 'lean') {
    const L = BUBBLE_LOOKS[look];
    this.mat = new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: WIND, uFlash: { value: 0 }, uFade: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main() {
          vec3 p = position;
          // The skin ripples as it moves.
          p += normal * (sin(p.y * 7.0 + uTime * 5.0) * 0.03 + sin(p.x * 9.0 - uTime * 4.0) * 0.02);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = p;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uFlash; uniform float uFade; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main() {
          float fres = pow(1.0 - max(dot(vN, vV), 0.0), 2.2);
          float swirl = 0.5 + 0.5 * sin(atan(vP.z, vP.x) * 3.0 + vP.y * 6.0 + uTime * 2.0);
          // Thick syrup, not a soap film: mostly opaque, brighter where the swirl catches the light.
          vec3 c = mix(${v3(L.dark)}, ${v3(L.bright)}, swirl * 0.6 + fres * 0.4);
          c += ${v3(L.rim)} * fres * 1.1 + ${v3(L.streak)} * pow(swirl, 6.0) * 0.6;
          ${L.crust ? `// Mostly plates of dark crust, crawling; the fire shows in the seams between them.
          float pl = sin(vP.x * 9.0 + sin(vP.y * 7.0 + uTime * 0.3) * 1.3) * sin(vP.y * 8.0 + sin(vP.z * 6.0) * 1.3 - uTime * 0.2) * sin(vP.z * 9.0 + sin(vP.x * 7.0) * 1.3);
          float seam = smoothstep(0.17, 0.0, abs(pl));
          c = mix(vec3(0.055, 0.032, 0.036) + ${v3(L.dark)} * fres * 0.35, c, seam);` : ''}
          c = mix(c, vec3(1.0), uFlash);
          gl_FragColor = vec4(c, (${L.alpha.toFixed(2)} + fres * ${(1 - L.alpha).toFixed(2)}) * uFade);
        }`,
    });
    this.body = new Mesh(new IcosahedronGeometry(r, 3), this.mat);
    this.body.position.y = r;
    this.shine = glowSprite(L.shine, r * 0.7, look === 'lean' ? 0.85 : 0.2, true);
    this.shine.position.set(-r * 0.35, r * 1.55, r * 0.3);
    const glow = glowSprite(L.glow, r * 3.2, look === 'lean' ? 0.3 : 0.2, true);
    glow.position.y = r;
    glow.material.blending = AdditiveBlending;
    this.group.add(this.body, this.shine, glow);
  }

  /** `lift` metres off the ground (a hop), `squash` −1 (flattened on landing) … 1 (stretched in a leap), `flash` 0..1. */
  update(dt: number, lift: number, squash: number, flash: number): void {
    this.mat.uniforms.uFlash.value = flash;
    if (this.pop >= 0) {
      // Popped: it swells and is gone in a quarter of a second.
      this.pop += dt;
      const k = Math.min(1, this.pop / 0.25);
      this.body.scale.setScalar(1 + k * 0.6);
      this.mat.uniforms.uFade.value = 1 - k;
      this.shine.visible = false;
      this.group.visible = k < 1;
      return;
    }
    const sy = 1 + squash * 0.35;
    const sxz = 1 - squash * 0.18;
    this.body.scale.set(sxz, sy, sxz);
    this.body.position.y = this.r * sy + lift;
    this.shine.position.y = this.r * 1.55 * sy + lift;
  }

  /** Pops (death). */
  burst(): void {
    if (this.pop < 0) this.pop = 0;
  }

  /** Whole again (respawn). */
  reset(): void {
    this.pop = -1;
    this.group.visible = true;
    this.shine.visible = true;
    this.body.scale.setScalar(1);
    this.mat.uniforms.uFade.value = 1;
  }
}
