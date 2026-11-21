import {
  CanvasTexture, Color, DoubleSide, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, type Texture,
} from 'three';

/**
 * The Endless Halls' surfaces (world/Backrooms.ts): the damp office carpet underfoot and the drop-ceiling grid overhead
 * (the halls' terrain and sky: walls, lights, doors and shelves are Meshy models), and the painted things on them (the
 * dark room's glowing arrow, the graffiti, the store's sign). Textures are drawn once on a canvas and tiled.
 */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

function tex(c: HTMLCanvasElement, repeat: number): Texture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = 1000; // RepeatWrapping
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

/** Damp cobalt office carpet, `size` m square, its corner at (x0, z0), at height y; one tile of the pattern is 4 m. */
export function carpet(x0: number, z0: number, size: number, y: number): Mesh {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#26306a'; g.fillRect(0, 0, 256, 256);
  // The pile: fine speckle, a little lighter and darker.
  for (let i = 0; i < 9000; i++) {
    const v = Math.random();
    g.fillStyle = v < 0.5 ? 'rgba(10,14,40,0.35)' : 'rgba(90,110,190,0.22)';
    g.fillRect(Math.random() * 256, Math.random() * 256, 1, 1);
  }
  // Damp stains, darker rings.
  for (let i = 0; i < 2; i++) {
    const x = Math.random() * 256, y2 = Math.random() * 256, r = 14 + Math.random() * 22;
    const grad = g.createRadialGradient(x, y2, r * 0.3, x, y2, r);
    grad.addColorStop(0, 'rgba(8,10,30,0.06)'); grad.addColorStop(0.85, 'rgba(8,10,30,0.14)'); grad.addColorStop(1, 'rgba(8,10,30,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y2, r, 0, Math.PI * 2); g.fill();
  }
  const m = new Mesh(new PlaneGeometry(size, size), new MeshStandardMaterial({ map: tex(c, size / 4), roughness: 1, metalness: 0 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x0 + size / 2, y, z0 + size / 2);
  m.receiveShadow = true;
  return m;
}

/** The drop ceiling: pale tiles in a thin grid, 1.25 m each (64 to the halls' 80 m span, so the seam never shifts them). */
export function ceiling(x0: number, z0: number, size: number, y: number): Mesh {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#8c9ccc'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1500; i++) { g.fillStyle = 'rgba(40,50,90,0.18)'; g.fillRect(Math.random() * 128, Math.random() * 128, 1, 1); }
  g.strokeStyle = '#3a4472'; g.lineWidth = 4; g.strokeRect(0, 0, 128, 128);
  const m = new Mesh(new PlaneGeometry(size, size), new MeshStandardMaterial({ map: tex(c, size / 1.25), roughness: 1, metalness: 0, color: new Color(0.55, 0.6, 0.8) }));
  m.rotation.x = Math.PI / 2;
  m.position.set(x0 + size / 2, y, z0 + size / 2);
  return m;
}

/** A painted sign: `draw` fills a w×h canvas; shown `width` m wide, glowing (unlit) when `glow`. */
export function painted(w: number, h: number, width: number, draw: (g: CanvasRenderingContext2D) => void, glow = false): Mesh {
  const [c, g] = canvas(w, h);
  draw(g);
  const t = tex(c, 1);
  t.repeat.set(1, 1);
  const mat = glow
    ? new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false })
    : new MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, side: DoubleSide, roughness: 1 });
  return new Mesh(new PlaneGeometry(width, (width * h) / w), mat);
}

/** The dark room's arrow, glowing cyan, pointing along +x of its plane. */
export function arrowSign(): Mesh {
  return painted(256, 128, 2.4, (g) => {
    g.shadowColor = '#7fe8ff'; g.shadowBlur = 24; g.fillStyle = '#a8f2ff';
    g.beginPath(); g.moveTo(20, 48); g.lineTo(150, 48); g.lineTo(150, 18); g.lineTo(236, 64); g.lineTo(150, 110); g.lineTo(150, 80); g.lineTo(20, 80); g.closePath(); g.fill();
  }, true);
}

/** Words on a wall: spray-painted (graffiti) or a glowing shop sign. */
export function words(text: string, color: string, width: number, glow: boolean, font = 'bold 64px Impact, sans-serif'): Mesh {
  return painted(512, 128, width, (g) => {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (glow) { g.shadowColor = color; g.shadowBlur = 18; }
    g.fillStyle = color;
    g.fillText(text, 256, 66);
  }, glow);
}
