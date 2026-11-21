import { CanvasTexture, CircleGeometry, Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three';

/**
 * The memory stage's floor (v15, "Who We Were"): a disc of soft violet light fading to nothing at its rim, so a
 * flashback stands on a remembered patch of ground in the dark, like something half-seen.
 */
export function memoryFloor(radius: number): Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 8, 128, 128, 128);
  grad.addColorStop(0, 'rgba(120, 92, 210, 0.95)');
  grad.addColorStop(0.45, 'rgba(70, 50, 150, 0.8)');
  grad.addColorStop(0.8, 'rgba(30, 20, 80, 0.35)');
  grad.addColorStop(1, 'rgba(10, 8, 30, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  // Faint rings, like ripples in remembered water.
  g.strokeStyle = 'rgba(200, 170, 255, 0.12)';
  for (let r = 20; r < 128; r += 18) { g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.stroke(); }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  const m = new Mesh(new CircleGeometry(radius, 64), new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  return m;
}
