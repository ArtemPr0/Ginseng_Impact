/**
 * Lava (the Star Sea; the playtest of 2026-12-27: "the lava looks more like fire"): rock, not flame. A dark crust in
 * plates with the fire only in the cracks between them and in the patches where the crust is thin; a sea of it out
 * past the fog, and the rough shore of cooled rock a land lies in it with.
 */
import { BufferAttribute, BufferGeometry, CircleGeometry, Color, DoubleSide, Mesh, ShaderMaterial, Vector4 } from 'three';
import { GLSL_NOISE, GLSL_SDRECT } from './glsl';
import { WIND } from './Materials';

/**
 * Lava's colours (linear light): its crust, and what heat adds to it: red first (all of it by 0.6 of the way), orange
 * late and never much (a deep orange at the very top: with more it bloomed to yellow-white and read as fire again).
 * Nothing glows under `from`: most of a field is crust.
 */
export const LAVA_LOOK = { from: 0.12, crust: [0.035, 0.022, 0.03], red: 1.5, orange: 0.34, yellow: 0.03 } as const;

/** Lava at `heat` (0 cold crust … 1 the middle of a crack), linear light. The shaders below mirror it (LAVA_GLSL). */
export function lavaColor(heat: number): [number, number, number] {
  const L = LAVA_LOOK;
  const t = Math.min(1, Math.max(0, (heat - L.from) / (1 - L.from)));
  const s = Math.min(1, t / 0.6);
  return [L.crust[0] + L.red * s * s * (3 - 2 * s), L.crust[1] + L.orange * t ** 2.2, L.crust[2] + L.yellow * t ** 3];
}

const f = (n: number): string => n.toFixed(4);
const LAVA_GLSL = /* glsl */ `
vec3 lavaColor(float heat) {
  float t = clamp((heat - ${f(LAVA_LOOK.from)}) / ${f(1 - LAVA_LOOK.from)}, 0.0, 1.0);
  return vec3(${LAVA_LOOK.crust.map(f).join(', ')}) + vec3(${f(LAVA_LOOK.red)} * smoothstep(0.0, 0.6, t), ${f(LAVA_LOOK.orange)} * pow(t, 2.2), ${f(LAVA_LOOK.yellow)} * t * t * t);
}`;

const FOG = (): Record<string, { value: unknown }> => ({ fogColor: { value: new Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 }, fogDensity: { value: 0.01 } });
const VERTEX = /* glsl */ `
  varying vec3 vW;
  #include <fog_pars_vertex>
  void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

/** A rectangle of land as the shader takes it: x0, x1, z0, z1. */
const bounds = (l: { x: number; z: number; hw: number; hd: number }): Vector4 => new Vector4(l.x - l.hw, l.x + l.hw, l.z - l.hd, l.z + l.hd);

/**
 * A sea of lava: a disc `r` m across about (x, z) at height `y`, in the scene's fog. Plates of dark crust drift south,
 * the cracks between them glowing, wide patches of thin crust coming and going; it burns brightest against the
 * `lands` it lies round (up to two rectangles). Far off, where a plate is smaller than a pixel, it is its own mean.
 */
export function lavaSea(x: number, z: number, r: number, y: number, lands: ReadonlyArray<{ x: number; z: number; hw: number; hd: number }> = []): Mesh {
  const none = new Vector4(1e6, 1e6 + 1, 1e6, 1e6 + 1);
  const mat = new ShaderMaterial({
    fog: true,
    uniforms: { ...FOG(), uTime: WIND, uLandA: { value: lands[0] ? bounds(lands[0]) : none }, uLandB: { value: lands[1] ? bounds(lands[1]) : none } },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec4 uLandA; uniform vec4 uLandB;
      varying vec3 vW;
      #include <fog_pars_fragment>
      ${GLSL_NOISE}
      ${GLSL_SDRECT}
      ${LAVA_GLSL}
      void main() {
        vec2 q = vW.xz;
        float dist = distance(cameraPosition, vW);
        // The sea creeps south, and its crust wanders as it goes.
        vec2 p = q + vec2(0.0, uTime * 0.1);
        vec2 wander = vec2(fbm(p * 0.05 + 3.1), fbm(p * 0.05 + 9.7));
        p += (wander - 0.5) * 7.0;
        // Where the crust is thin: wide patches that come and go.
        float thin = smoothstep(0.44, 0.7, fbm(q * 0.021 + vec2(uTime * 0.006, 0.0)));
        // Plates, and smaller ones between them where it is thin; a crack is wider the farther off (never under a pixel).
        vec2 big = cells(p * 0.15);
        vec2 small = cells(p * 0.42 + 5.0);
        float w = 0.04 + dist * 0.0007;
        float crack = smoothstep(w * 2.0 + thin * 0.05, 0.0, big.y - big.x);
        crack = max(crack, smoothstep(w * 1.5 + 0.01, 0.0, small.y - small.x) * (0.12 + 0.88 * thin));
        float pulse = 0.8 + 0.2 * sin(uTime * 0.8 + wander.x * 14.0);
        // (Under thin crust a dull red shows through the plates themselves, strongest at each one's middle.)
        float heat = max(crack * pulse, thin * (0.13 + 0.16 * small.x));
        // Against the rock it lies round it is a little more open.
        float shore = min(sdRect(q, uLandA), sdRect(q, uLandB));
        heat = max(heat, smoothstep(26.0, 6.0, shore + (wander.y - 0.5) * 10.0) * 0.3 * pulse);
        heat = mix(clamp(heat, 0.0, 1.0), 0.2 + thin * 0.12, smoothstep(150.0, 320.0, dist));
        vec3 c = lavaColor(heat);
        // The crust is rough rock: lighter and darker in patches (the glow is not).
        c *= mix(0.55 + 0.9 * fbm(p * 1.1), 1.0, smoothstep(${f(LAVA_LOOK.from)}, 0.45, heat));
        gl_FragColor = vec4(c, 1.0);
        #include <fog_fragment>
      }`,
  });
  const geo = new CircleGeometry(r, 96);
  geo.rotateX(-Math.PI / 2);
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

/**
 * The shore a land has in lava: a low bank at the land's edge (`bank` m out, down to `lip` m over the lava), then a
 * shelf of cooled crust out to the shore's line (shoreLine: `line` m, least and most), sloping to the lava's level and
 * `bump` m rough, then under it (`under` m down, `past` m on). A column of it every `step` m along the edge, `shelf`
 * rows across the shelf. Solid to stand on (shoreFootprints): kept `margin` m inside the line, a column's step in up to
 * `split` boxes so that none loses more than `fine` m of shelf, a corner in strips `strip` m wide.
 */
export const SHORE = { step: 1.3, bank: 0.6, shelf: 6, line: [3, 20] as const, lip: 0.13, bump: 0.05, under: 0.4, past: 2.5, margin: 0.3, fine: 0.5, split: 8, strip: 0.65 } as const;

type Gap = { x: number; z: number; r: number };

/**
 * How far out from the land's edge the crust goes under the lava, `s` m along an edge `around` m long in all: in long
 * coves and points (some 90 m apart) with smaller ones on them, never the same for long (no straight shoreline,
 * however straight the land's own edge is), and meeting itself where the walk round the land ends.
 */
export function shoreLine(s: number, around: number): number {
  const a = (s / around) * Math.PI * 2;
  // (Whole numbers of waves round the land, nearest the lengths wanted.)
  const k = (per: number): number => Math.max(1, Math.round(around / per));
  const n = 0.5 + 0.27 * Math.sin(a * k(88) + 1.3) + 0.15 * Math.sin(a * k(27) + 4.1) + 0.07 * Math.sin(a * k(10.3) + 0.4);
  return SHORE.line[0] + (SHORE.line[1] - SHORE.line[0]) * n;
}

/** The shore's height against the land's level (m, negative), `d` m out from the land's edge where its line is `line` m out (shoreLine), the lava `drop` m down. */
export function shoreHeight(d: number, s: number, drop: number, line: number): number {
  const S = SHORE, bank = Math.min(S.bank, line * 0.6);
  if (d <= bank) return -0.02 - (drop - S.lip - 0.02) * (d / bank);
  if (d > line) return -drop - S.under * Math.min(1, (d - line) / S.past);
  const v = (d - bank) / (line - bank);
  return -(drop - S.lip) - S.lip * v * v + S.bump * Math.sin(Math.PI * v) * (0.5 + 0.5 * Math.sin(s * 1.9 + v * 7.0));
}

/**
 * A point (dx, dz) from the middle of a land `hw` × `hd` m either side of it: how far `out` from the land's edge it is
 * (0 on the land), and `s`, how far along the edge the nearest point of it is (walked from the -x -z corner toward +x).
 */
export function shoreAt(dx: number, dz: number, hw: number, hd: number): { out: number; s: number } {
  const cx = Math.min(hw, Math.max(-hw, dx)), cz = Math.min(hd, Math.max(-hd, dz));
  const out = Math.hypot(dx - cx, dz - cz);
  // (The nearest edge point: the clamped point when outside; from inside, the nearest side's.)
  let ex = cx, ez = cz;
  if (out === 0) {
    const toX = hw - Math.abs(dx), toZ = hd - Math.abs(dz);
    if (toX < toZ) ex = Math.sign(dx || 1) * hw; else ez = Math.sign(dz || 1) * hd;
  }
  const w = hw * 2, d = hd * 2;
  let s: number;
  if (ez === -hd && ex < hw) s = ex + hw;
  else if (ex === hw && ez < hd) s = w + ez + hd;
  else if (ez === hd && ex > -hw) s = w + d + (hw - ex);
  else s = w + d + w + (hd - ez);
  return { out, s };
}

/** The shore's line at the edge point (px, pz) of the world, `s` m along: shoreLine, drawn in to the bank at a gap. */
function lineAt(px: number, pz: number, s: number, around: number, gaps: ReadonlyArray<Gap>): number {
  let line = shoreLine(s, around);
  for (const g of gaps) { const d = Math.hypot(px - g.x, pz - g.z); line = Math.min(line, 0.4 + (line - 0.4) * Math.min(1, Math.max(0, (d - g.r) / g.r))); }
  return line;
}

/** The land's four sides, walked once round from the -x -z corner toward +x: where each starts, its way along and its way out. */
function sides(hw: number, hd: number): Array<{ ax: number; az: number; tx: number; tz: number; nx: number; nz: number; len: number; s0: number }> {
  const corners: Array<[number, number]> = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  let s0 = 0;
  return corners.map(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % 4];
    const len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / len, tz = (bz - az) / len;
    // (Outward is to the right of the way round.)
    const side = { ax, az, tx, tz, nx: tz, nz: -tx, len, s0 };
    s0 += len;
    return side;
  });
}

type Side = ReturnType<typeof sides>[number];

/**
 * The shore's line at each of a side's columns, from its start to the corner it ends at (the land at (x, z)): the
 * mesh's own columns (lavaShore), the shelf between two of them straight; the last is the corner's, drawn round it.
 */
function sideLines(x: number, z: number, sd: Side, around: number, gaps: ReadonlyArray<Gap>): number[] {
  const n = Math.ceil(sd.len / SHORE.step);
  return Array.from({ length: n + 1 }, (_, k) => lineAt(x + sd.ax + sd.tx * sd.len * (k / n), z + sd.az + sd.tz * sd.len * (k / n), sd.s0 + sd.len * (k / n), around, gaps));
}

/**
 * How far out from the land's edge the drawn shelf runs, toward any point of the world: read off the mesh's own
 * columns (straight between two; one line round a corner). What stands on the shore is measured against this.
 */
export function shoreReach(x: number, z: number, hw: number, hd: number, gaps: ReadonlyArray<Gap> = []): (wx: number, wz: number) => number {
  const around = (hw + hd) * 4, sds = sides(hw, hd), lines = sds.map((sd) => sideLines(x, z, sd, around, gaps));
  return (wx, wz) => {
    const { s } = shoreAt(wx - x, wz - z, hw, hd);
    const i = Math.max(0, sds.findIndex((sd) => s < sd.s0 + sd.len));
    const l = lines[i], n = l.length - 1, u = Math.min(n, Math.max(0, ((s - sds[i].s0) / sds[i].len) * n)), k = Math.min(n - 1, Math.floor(u));
    return l[k] + (l[k + 1] - l[k]) * (u - k);
  };
}

/**
 * The shore of a land (`hw` × `hd` m either side of (x, z), its floor at `top`) in lava `drop` m below it: a low bank
 * of dark rock at the land's edge, a shelf of cooled crust running out a different way at every step, and the lava's
 * light on it where it goes under. At a `gap` (the mouth of a river: within `r` m of it) there is only the bank.
 */
export function lavaShore(x: number, z: number, hw: number, hd: number, top: number, drop: number, gaps: ReadonlyArray<Gap> = []): Mesh {
  const S = SHORE, around = (hw + hd) * 4;
  // A column every step along each side, and a fan of them round each corner (the corner's own line, turned).
  const cols: Array<{ px: number; pz: number; nx: number; nz: number; s: number }> = [];
  for (const sd of sides(hw, hd)) {
    const n = Math.ceil(sd.len / S.step);
    for (let k = 0; k < n; k++) cols.push({ px: sd.ax + sd.tx * sd.len * (k / n), pz: sd.az + sd.tz * sd.len * (k / n), nx: sd.nx, nz: sd.nz, s: sd.s0 + sd.len * (k / n) });
    const bx = sd.ax + sd.tx * sd.len, bz = sd.az + sd.tz * sd.len;
    // (The next side's outward is this one's turned a quarter.)
    for (let k = 1; k < 6; k++) { const a = (k / 6) * Math.PI / 2; cols.push({ px: bx, pz: bz, nx: sd.nx * Math.cos(a) - sd.nz * Math.sin(a), nz: sd.nz * Math.cos(a) + sd.nx * Math.sin(a), s: sd.s0 + sd.len }); }
  }
  const rows = S.shelf + 3;
  const pos = new Float32Array(cols.length * rows * 3);
  cols.forEach((c, i) => {
    const line = lineAt(x + c.px, z + c.pz, c.s, around, gaps), bank = Math.min(S.bank, line * 0.6);
    for (let j = 0; j < rows; j++) {
      // (The land's edge, the bank's foot, the shelf out to the line, and on under the lava.)
      const d = j === 0 ? 0 : j <= S.shelf + 1 ? bank + (line - bank) * ((j - 1) / S.shelf) : line + S.past;
      const o = (i * rows + j) * 3;
      pos[o] = c.px + c.nx * d; pos[o + 1] = shoreHeight(d, c.s, drop, line); pos[o + 2] = c.pz + c.nz * d;
    }
  });
  const index: number[] = [];
  for (let i = 0; i < cols.length; i++) {
    const a = i * rows, b = ((i + 1) % cols.length) * rows;
    for (let j = 0; j < rows - 1; j++) index.push(a + j, b + j, a + j + 1, b + j, b + j + 1, a + j + 1);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setIndex(index);
  const mat = new ShaderMaterial({
    fog: true, side: DoubleSide,
    uniforms: FOG(),
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 vW;
      #include <fog_pars_fragment>
      ${GLSL_NOISE}
      ${LAVA_GLSL}
      void main() {
        // Dark rock (written as it should look, then into linear light, as the floors are).
        vec3 c = mix(vec3(0.075, 0.06, 0.1), vec3(0.16, 0.13, 0.19), fbm(vW.xz * 0.8)) * (0.6 + 0.6 * fbm(vW.xz * 3.3));
        vec2 cl = cells(vW.xz * 0.5);
        float crack = smoothstep(0.07, 0.0, cl.y - cl.x);
        c *= 1.0 - crack * 0.55;
        c = pow(c, vec3(2.2));
        // The lava's light on it: a bright rim where it goes under, and a little fire left in the cracks of the shelf.
        float rim = smoothstep(${f(top - drop + 0.07)}, ${f(top - drop - 0.03)}, vW.y);
        float warm = smoothstep(${f(top - 0.25)}, ${f(top - drop)}, vW.y);
        float heat = max(rim * 0.8, warm * crack * 0.42);
        c += lavaColor(${f(LAVA_LOOK.from)} + ${f(1 - LAVA_LOOK.from)} * heat) - lavaColor(0.0);
        gl_FragColor = vec4(c, 1.0);
        #include <fog_fragment>
      }`,
  });
  const m = new Mesh(geo, mat);
  m.position.set(x, top, z);
  return m;
}

/**
 * The shore's shelf as ground (nothing in the game is walked through; nobody stands on the lava): the drawn rock,
 * column for column. Each step of a side between two of the mesh's columns is a box out to the nearer of their lines
 * less the margin, or several where the line runs in or out fast (none losing more than SHORE.fine m of shelf); each
 * corner's quarter-round is a stair of strips inside its arc. Their tops at the shelf's middle height, a step under
 * the land. None where the shelf is narrower than the bank is wide (a river's mouth).
 * (Until the review of 2026-12-28 a box took the least line of 2.6 m of shore, so 5 m of drawn shelf by a river's
 * mouth had nothing under it, and each corner was a whole disc, which held the hero up on open lava beside it.)
 */
export function shoreFootprints(x: number, z: number, hw: number, hd: number, top: number, drop: number, gaps: ReadonlyArray<Gap> = []): Array<{ kind: 'box'; x: number; z: number; hw: number; hd: number; top: number }> {
  const S = SHORE, at = top - drop + S.lip / 2, around = (hw + hd) * 4;
  const out: ReturnType<typeof shoreFootprints> = [];
  // (A box by two opposite corners: the land's sides run along the axes, and so do their ways out.)
  const box = (ax: number, az: number, bx: number, bz: number): void => { out.push({ kind: 'box', x: (ax + bx) / 2, z: (az + bz) / 2, hw: Math.abs(bx - ax) / 2, hd: Math.abs(bz - az) / 2, top: at }); };
  for (const sd of sides(hw, hd)) {
    const lines = sideLines(x, z, sd, around, gaps), n = lines.length - 1, step = sd.len / n;
    const ex = x + sd.ax, ez = z + sd.az;
    for (let k = 0; k < n; k++) {
      const m = Math.min(S.split, Math.max(1, Math.ceil(Math.abs(lines[k + 1] - lines[k]) / S.fine)));
      for (let i = 0; i < m; i++) {
        const reach = Math.min(lines[k] + (lines[k + 1] - lines[k]) * (i / m), lines[k] + (lines[k + 1] - lines[k]) * ((i + 1) / m)) - S.margin;
        if (reach < S.bank) continue;
        const a0 = (k + i / m) * step, a1 = (k + (i + 1) / m) * step;
        box(ex + sd.tx * a0, ez + sd.tz * a0, ex + sd.tx * a1 + sd.nx * reach, ez + sd.tz * a1 + sd.nz * reach);
      }
    }
    // The corner this side ends at: out along this side's way out and the next side's (this one's turned a quarter).
    const r = lines[n] - S.margin;
    if (r < S.bank) continue;
    const bx = ex + sd.tx * sd.len, bz = ez + sd.tz * sd.len, m = Math.ceil(r / S.strip);
    for (let i = 0; i < m; i++) {
      const u0 = r * (i / m), u1 = r * ((i + 1) / m), v = Math.sqrt(Math.max(0, r * r - u1 * u1));
      if (v < 0.05) continue;
      box(bx + sd.nx * u0, bz + sd.nz * u0, bx + sd.nx * u1 - sd.nz * v, bz + sd.nz * u1 + sd.nx * v);
    }
  }
  return out;
}
