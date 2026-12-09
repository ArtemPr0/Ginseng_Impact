/**
 * Sir Aldric's Moonfall (DfOUPIOuc6E): the huge red cracked moon that comes down over a burning city, meteors raining
 * round it, until one thrust of his sword splits it: a white flash, its cracks run with lava, and it breaks in two
 * halves that drift apart and burn out. Two hemispheres of one cracked red rock (its cracks an emissive canvas that
 * flares as it breaks), a red halo behind; meteors are small burning heads with a trail. Used by combat/ReelMoves.
 */
import { AdditiveBlending, CanvasTexture, Color, Group, Mesh, MeshStandardMaterial, SphereGeometry, Sprite, SpriteMaterial, type Object3D, type Texture } from 'three';
import { glowSprite } from './Glow';

/** A glow (a plain additive sprite where there is no canvas to draw one: tests). */
function glow(color: number, scale: number, opacity: number): Sprite {
  if (typeof document !== 'undefined') return glowSprite(color, scale, opacity);
  const s = new Sprite(new SpriteMaterial({ color, blending: AdditiveBlending, transparent: true, opacity, depthWrite: false }));
  s.scale.setScalar(scale);
  return s;
}

let cracks: Texture | null | undefined;
/** The moon's surface: dark red rock, and the lava cracks over it (the emissive map: black rock, glowing lines). */
function crackTexture(): Texture | null {
  if (cracks !== undefined) return cracks;
  if (typeof document === 'undefined') return (cracks = null);
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  if (!g) return (cracks = null);
  g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256);
  let seed = 23;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    let x = rnd() * 512, y = 20 + rnd() * 216;
    g.strokeStyle = `rgba(255,${120 + rnd() * 90},${30 + rnd() * 40},${0.6 + rnd() * 0.4})`;
    g.lineWidth = 1 + rnd() * 3.5;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 70; y += (rnd() - 0.5) * 40; g.lineTo(x, y); }
    g.stroke();
  }
  return (cracks = new CanvasTexture(c));
}

export class FallingMoon {
  readonly group = new Group();
  private readonly halves: Mesh[] = [];
  private readonly mat: MeshStandardMaterial;
  private readonly halo: Sprite;

  constructor(readonly radius: number) {
    this.group.name = 'moonfall-moon';
    const map = crackTexture();
    this.mat = new MeshStandardMaterial({
      color: new Color(0x8a1a10), roughness: 0.95, metalness: 0, emissive: new Color(0xff4a12), emissiveMap: map, emissiveIntensity: 1.4,
      transparent: true, opacity: 1,
    });
    this.mat.forceSinglePass = true;
    // Two halves of one sphere, split down a vertical plane: they part when he breaks it.
    for (const [start, side] of [[0, 1], [Math.PI, -1]] as const) {
      const m = new Mesh(new SphereGeometry(radius, 40, 24, start, Math.PI), this.mat);
      m.userData.side = side;
      this.halves.push(m);
      this.group.add(m);
    }
    this.halo = glow(0xff2a10, radius * 3.4, 0.55);
    this.group.add(this.halo);
  }

  /** How far the cracks have opened (0 a dull red rock, 1 running with lava). */
  crack(k: number): void {
    this.mat.emissiveIntensity = 1.4 + k * 2.6;
  }

  /** The halves parting after the blow, `u` 0..1: they drift apart, tumble and burn out. */
  split(u: number): void {
    const e = Math.min(1, Math.max(0, u));
    for (const m of this.halves) {
      const side = m.userData.side as number;
      m.position.set(0, 0, side * this.radius * 1.6 * e);
      m.position.y = -this.radius * 0.8 * e * e;
      m.rotation.x = side * e * 0.9;
    }
    this.mat.opacity = 1 - e * e;
    this.mat.emissiveIntensity = 4 * (1 - e) + 0.2;
    this.halo.material.opacity = 0.9 * (1 - e);
    this.halo.scale.setScalar(this.radius * (3.4 + e * 3));
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of this.halves) m.geometry.dispose();
    this.mat.dispose();
    this.halo.material.dispose();
  }
}

/** Frees a meteor's glows (each has its own materials). */
export function disposeMeteor(m: Object3D): void {
  for (const c of m.children) (c as Sprite).material.dispose();
}

/** A meteor: a burning head with a short trail behind it (a stretched second glow), additive. */
export function meteorHead(color = 0xff6a1a): Group {
  const g = new Group();
  g.name = 'moonfall-meteor';
  const head = glow(color, 1.6, 0.95);
  const trail = glow(0xff3a10, 1.2, 0.5);
  trail.position.y = 1.4;
  trail.scale.set(0.9, 3.2, 1);
  for (const s of [head, trail]) s.material.blending = AdditiveBlending;
  g.add(head, trail);
  return g;
}
