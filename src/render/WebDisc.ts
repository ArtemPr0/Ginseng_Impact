// A spider's web as it is drawn: the Spider Chapel's spat webs, its dropped net, and the silk a snared hero stands in.
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial } from 'three';
import { PALETTE } from './palette';

/**
 * A web's shape: `spokes` out from its middle, and rings between them at `rings` of its radius, each sagging to `sag`
 * of that between two spokes, as silk does. Its silk is `silk` of the web's radius wide, never under `thin` metres (a
 * hair) nor over `thick` (a rope).
 */
export const WEB = { spokes: 10, rings: [0.3, 0.55, 0.8, 1], sag: 0.9, silk: 0.035, thin: 0.03, thick: 0.07 } as const;

/** How wide the silk of a web `r` metres to its rim is, in metres. */
export function silkWidth(r: number): number {
  return Math.min(WEB.thick, Math.max(WEB.thin, r * WEB.silk));
}

/** The strands of a web `r` metres to its rim, in its own plane: [x0, y0, x1, y1] each, the spokes first. */
export function webStrands(r: number): Array<[number, number, number, number]> {
  const out: Array<[number, number, number, number]> = [];
  const n = WEB.spokes;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push([0, 0, Math.cos(a) * r, Math.sin(a) * r]);
  }
  for (const k of WEB.rings) {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
      const mx = Math.cos(am) * r * k * WEB.sag, my = Math.sin(am) * r * k * WEB.sag;
      out.push([Math.cos(a0) * r * k, Math.sin(a0) * r * k, mx, my]);
      out.push([mx, my, Math.cos(a1) * r * k, Math.sin(a1) * r * k]);
    }
  }
  return out;
}

/**
 * A spider's web: spokes and rings of pale silk in the xy plane, `r` metres to its rim. Each strand is a ribbon with a
 * width in the world (silkWidth), so it reads the same on any screen: drawn as lines one pixel wide it was a hair on a
 * sharp one, and nothing at all from across a graveyard (the playtest of 2026-12-27).
 */
export function webDisc(r: number, opacity: number): Group {
  const g = new Group();
  const half = silkWidth(r) / 2;
  const pos: number[] = [], idx: number[] = [];
  for (const [x0, y0, x1, y1] of webStrands(r)) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
    const nx = (-dy / l) * half, ny = (dx / l) * half;
    const at = pos.length / 3;
    pos.push(x0 + nx, y0 + ny, 0, x0 - nx, y0 - ny, 0, x1 - nx, y1 - ny, 0, x1 + nx, y1 + ny, 0);
    idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  g.add(new Mesh(geo, new MeshBasicMaterial({ color: PALETTE.moon, transparent: true, opacity, depthWrite: false, toneMapped: false, side: DoubleSide })));
  return g;
}
