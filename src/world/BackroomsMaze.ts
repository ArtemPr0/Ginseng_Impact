/**
 * The Endless Halls (the playtest of 2026-11-21: "a random labyrinth that makes no sense geometrically", the Backrooms):
 * an N×N grid of CELL-metre cells whose edges wrap round (a torus), so walking on and on brings you back where you were
 * without ever passing a wall that says so. Built from a seed, so every screen in a co-op game has the same halls. Its
 * walls are a spanning tree (every cell reachable) with many more knocked through (an open office, not a corridor
 * puzzle), and seven cells are the user's reference rooms.
 */
/** The halls' seed: one maze, the same on every screen. */
export const HALLS_SEED = 1121;
export const CELL = 8;
export const N = 10;

export type Cell = readonly [number, number];
export type Special = 'entry' | 'pool' | 'flooded' | 'dark' | 'graffiti' | 'store' | 'exit' | 'slanted';

export interface Maze {
  /** A wall on the east side of cell (i, j) (between it and (i+1, j)), and on its south side (toward (i, j+1)). */
  east: boolean[][];
  south: boolean[][];
  special: Record<Special, Cell>;
  /** Which way the dark room's glowing arrow points (a step toward the EXIT): [di, dj]. */
  arrow: [number, number];
}

const mod = (a: number) => ((a % N) + N) % N;

function rng(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export function maze(seed: number): Maze {
  const r = rng(seed);
  const east = Array.from({ length: N }, () => Array<boolean>(N).fill(true));
  const south = Array.from({ length: N }, () => Array<boolean>(N).fill(true));
  // A spanning tree by a random walk (every cell reachable).
  const seen = Array.from({ length: N }, () => Array<boolean>(N).fill(false));
  const stack: Cell[] = [[0, 0]];
  seen[0][0] = true;
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const next = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).filter(([di, dj]) => !seen[mod(i + di)][mod(j + dj)]);
    if (!next.length) { stack.pop(); continue; }
    const [di, dj] = next[Math.floor(r() * next.length)];
    open(east, south, i, j, di, dj);
    const c: Cell = [mod(i + di), mod(j + dj)];
    seen[c[0]][c[1]] = true;
    stack.push(c);
  }
  // Then many more walls knocked through: wide rooms, pillars of wall standing alone, loops.
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (r() < 0.45) east[i][j] = false;
    if (r() < 0.45) south[i][j] = false;
  }
  // Eight distinct cells: the way in, then the reference rooms.
  const order: Special[] = ['entry', 'pool', 'flooded', 'dark', 'graffiti', 'store', 'exit', 'slanted'];
  const cells: Cell[] = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) cells.push([i, j]);
  for (let k = cells.length - 1; k > 0; k--) { const m = Math.floor(r() * (k + 1)); [cells[k], cells[m]] = [cells[m], cells[k]]; }
  const special = Object.fromEntries(order.map((k, i) => [k, cells[i]])) as Record<Special, Cell>;
  const m: Maze = { east, south, special, arrow: [1, 0] };
  const way = route(m, special.dark, special.exit);
  if (way.length > 1) m.arrow = step(way[0], way[1]);
  return m;
}

function open(east: boolean[][], south: boolean[][], i: number, j: number, di: number, dj: number): void {
  if (di === 1) east[i][j] = false;
  else if (di === -1) east[mod(i - 1)][j] = false;
  else if (dj === 1) south[i][j] = false;
  else south[i][mod(j - 1)] = false;
}

/** The ways out of cell (i, j) (any whole numbers: they wrap), as steps [di, dj]. */
export function openings(m: Maze, i: number, j: number): Array<[number, number]> {
  const a = mod(i), b = mod(j);
  const out: Array<[number, number]> = [];
  if (!m.east[a][b]) out.push([1, 0]);
  if (!m.east[mod(a - 1)][b]) out.push([-1, 0]);
  if (!m.south[a][b]) out.push([0, 1]);
  if (!m.south[a][mod(b - 1)]) out.push([0, -1]);
  return out;
}

/** The cell at (i, j) on the torus. */
export function cellAt(_m: Maze, i: number, j: number): Cell {
  return [mod(i), mod(j)];
}

/** The shortest way from one cell to another (both ends included), round the torus. */
export function route(m: Maze, from: Cell, to: Cell): Cell[] {
  const prev = new Map<string, string>();
  const key = (c: Cell) => `${c[0]},${c[1]}`;
  const q: Cell[] = [from];
  prev.set(key(from), '');
  while (q.length) {
    const c = q.shift()!;
    if (c[0] === to[0] && c[1] === to[1]) break;
    for (const [di, dj] of openings(m, c[0], c[1])) {
      const n: Cell = [mod(c[0] + di), mod(c[1] + dj)];
      if (prev.has(key(n))) continue;
      prev.set(key(n), key(c));
      q.push(n);
    }
  }
  if (!prev.has(key(to))) return [];
  const out: Cell[] = [];
  for (let k = key(to); k; k = prev.get(k)!) out.unshift(k.split(',').map(Number) as unknown as Cell);
  return out;
}

function step(a: Cell, b: Cell): [number, number] {
  const d = (x: number) => (Math.abs(x) > 1 ? -Math.sign(x) : x);
  return [d(b[0] - a[0]), d(b[1] - a[1])];
}

/**
 * Where (x, z) (metres from the halls' corner) has walked off the torus: the shift that brings it back on, the same
 * whole span for the hero and the camera (and so no jump in what is seen: the halls repeat past each edge).
 */
export function wrapShift(x: number, z: number): [number, number] {
  const span = N * CELL;
  const f = (v: number) => (v >= span ? -span : v < 0 ? span : 0);
  return [f(x), f(z)];
}
