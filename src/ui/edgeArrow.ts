/**
 * Where to show a friend's tag (the co-op pass of 2026-11-20: friends off screen were lost): on screen, where they
 * are; off it or behind the camera, held at the screen's edge (inside `margin`) with an arrow turned toward them.
 * (nx, ny): their projected position in clip space; `behind`: projected from behind the camera (z > 1).
 * `angle`: radians, screen space (0 = right, positive = down).
 */
export function edgeArrow(nx: number, ny: number, behind: boolean, w: number, h: number, margin: number): { x: number; y: number; angle: number; edge: boolean } {
  let x = nx, y = ny;
  // (Behind the camera the projection is mirrored through the centre.)
  if (behind) { x = -x; y = -y; }
  const inside = !behind && Math.abs(x) <= 1 && Math.abs(y) <= 1;
  const sx = ((x + 1) / 2) * w, sy = ((1 - y) / 2) * h;
  if (inside) return { x: sx, y: sy, angle: 0, edge: false };
  const cx = w / 2, cy = h / 2;
  let dx = sx - cx, dy = sy - cy;
  if (behind && Math.hypot(dx, dy) < 1) { dx = 0; dy = 1; }
  const hx = cx - margin, hy = cy - margin;
  const k = Math.min(hx / Math.max(1e-6, Math.abs(dx)), hy / Math.max(1e-6, Math.abs(dy)));
  return { x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx), edge: true };
}
