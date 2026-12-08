import { BufferGeometry, CanvasTexture, Mesh, MeshBasicMaterial, SphereGeometry } from 'three';

/** The huge purple moon over the galleons (10-13 s): a cratered disc in the sky, unlit, fog-free; the bloom does the rest. */
export function purpleMoon(radius: number): Mesh {
  let map: CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = '#9a7aff'; g.fillRect(0, 0, 256, 256);
      let seed = 11;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 60; i++) {
        const x = rnd() * 256, y = rnd() * 256, r = 4 + rnd() * 26;
        g.fillStyle = `rgba(${60 + rnd() * 40},${30 + rnd() * 30},${150 + rnd() * 60},${0.25 + rnd() * 0.35})`;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      map = new CanvasTexture(c);
    }
  }
  const m = new Mesh(new SphereGeometry(radius, 32, 20) as BufferGeometry, new MeshBasicMaterial({ color: 0xb89aff, map, fog: false }));
  m.name = 'starsea-moon';
  return m;
}
