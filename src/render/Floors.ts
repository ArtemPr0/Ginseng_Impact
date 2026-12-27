/**
 * Floors drawn by shader on flat realm slabs (terrain, like the island's ground): fresh snow with a trodden path
 * (DeldocTvFiB's chapel), dark cracked flagstones (Def4LDkxikA's fountain hall), wet cobbles (DeVj-Z8POjl's
 * drowned street) and the planks of the vale's tavern (Dd5Bqt7vQ5T). Each is a plane laid just over its slab's
 * collider top.
 */
import { BackSide, CircleGeometry, Color, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector2, Vector4 } from 'three';
import { GLSL_NOISE, GLSL_SDRECT } from './glsl';

/** A lit floor: the shader's colour shaded by the scene's fog (the realms are foggy). */
function floorMaterial(body: string, decl = '', uniforms: Record<string, { value: unknown }> = {}): ShaderMaterial {
  return new ShaderMaterial({
    fog: true,
    uniforms: { fogColor: { value: new Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 }, fogDensity: { value: 0.01 }, ...uniforms },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      #include <fog_pars_vertex>
      void main() { vP = (modelMatrix * vec4(position, 1.0)).xz; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP;
      #include <fog_pars_fragment>
      ${GLSL_NOISE}
      ${decl}
      void main() {
        vec3 c;
        ${body}
        // The colours above are written as they should look on screen; the scene renders in linear light and converts
        // at the end, so without this an unlit floor shows as a lifted grey (0.13 comes out near 0.4).
        c = pow(max(c, vec3(0.0)), vec3(2.2));
        gl_FragColor = vec4(c, 1.0);
        #include <fog_fragment>
      }`,
  });
}

function plane(mat: ShaderMaterial, x: number, z: number, w: number, d: number, y: number, yaw = 0): Mesh {
  const m = new Mesh(new PlaneGeometry(w, d), mat);
  m.rotation.set(-Math.PI / 2, 0, yaw);
  m.position.set(x, y + 0.012, z);
  m.receiveShadow = true;
  return m;
}

/**
 * Fresh snow under a moon: blue-white drifts, sparkle that comes and goes as you move, and a trodden grey path along
 * `pathX` (world x; NaN for none) a few metres wide.
 */
export function snowGround(x: number, z: number, w: number, d: number, y: number, pathX = Number.NaN): Mesh {
  const m = floorMaterial(/* glsl */ `
    float drift = fbm(vP * 0.12);
    c = mix(vec3(0.24, 0.3, 0.46), vec3(0.5, 0.57, 0.76), drift);
    c *= 0.82 + 0.18 * fbm(vP * 1.1);
    float sparkle = step(0.985, hash(floor(vP * 18.0))) * (0.5 + 0.5 * sin(dot(cameraPosition.xz, vec2(3.1, 2.3)) + hash(floor(vP * 18.0)) * 40.0));
    c += vec3(0.6, 0.7, 0.9) * sparkle;
    ${Number.isNaN(pathX) ? '' : `float onPath = smoothstep(2.6, 1.2, abs(vP.x - (${pathX.toFixed(1)} + (fbm(vP * 0.05) - 0.5) * 6.0)));
    c = mix(c, vec3(0.36, 0.4, 0.52) * (0.85 + 0.3 * fbm(vP * 2.0)), onPath * 0.75);`}
  `);
  return plane(m, x, z, w, d, y);
}

/** Dark cracked flagstones, blue-black and wet, faintly lit purple in the cracks (the fountain hall, the court). */
export function flagstoneFloor(x: number, z: number, w: number, d: number, y: number, crackGlow = new Color(0.45, 0.15, 0.9)): Mesh {
  const m = floorMaterial(/* glsl */ `
    vec2 cl = cells(vP * 0.55);
    float seam = smoothstep(0.06, 0.0, cl.y - cl.x);
    float stone = hash(floor(vP * 0.55 + cl.x));
    c = mix(vec3(0.06, 0.07, 0.13), vec3(0.13, 0.14, 0.24), stone) * (0.75 + 0.35 * fbm(vP * 0.9));
    c *= 1.0 - seam * 0.7;
    float crack = smoothstep(0.03, 0.0, abs(fbm(vP * 0.25) - 0.5)) * 0.8;
    c += vec3(${crackGlow.r.toFixed(3)}, ${crackGlow.g.toFixed(3)}, ${crackGlow.b.toFixed(3)}) * (seam * 0.25 + crack * 0.35);
  `);
  return plane(m, x, z, w, d, y);
}

/** Night grass: blue-green tufts under the moon, a little lighter where the aurora catches it (the Dragon's Vale). */
export function grassGround(x: number, z: number, w: number, d: number, y: number): Mesh {
  const m = floorMaterial(/* glsl */ `
    float n = fbm(vP * 0.15);
    float tuft = fbm(vP * 2.4);
    c = mix(vec3(0.05, 0.12, 0.09), vec3(0.11, 0.24, 0.17), n) * (0.7 + 0.5 * tuft);
    c += vec3(0.03, 0.08, 0.06) * smoothstep(0.6, 0.9, fbm(vP * 0.04 + 7.0));
  `);
  return plane(m, x, z, w, d, y);
}

/**
 * A paved road's slabs (pavedRoad): rows `row` m deep across the road, each row's slabs one length in `len` (m) and
 * shifted along by the row's own amount (laid in bond: no joint runs on into the next row), a dark seam `seam` m wide
 * round every one.
 */
export const PAVING = { row: 0.62, len: [1.0, 1.9] as const, seam: 0.09 } as const;
const fr = (v: number): number => v - Math.floor(v);
/** glsl.ts's hash, here (the slabs' own numbers: paveAt mirrors the road's shader). */
function hash2(px: number, py: number): number {
  let x = fr(px * 0.1031), y = fr(py * 0.1031), z = fr(px * 0.1031);
  const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
  x += d; y += d; z += d;
  return fr((x + y) * z);
}
/**
 * The slab a world point (px, pz) is on: its row and its place in the row, that row's slab length (m), and how far
 * the point is from the slab's nearest edge (m; under half PAVING.seam it is in the seam). Mirrors the shader.
 */
export function paveAt(px: number, pz: number): { row: number; col: number; len: number; edge: number } {
  const row = Math.floor(pz / PAVING.row);
  const len = PAVING.len[0] + (PAVING.len[1] - PAVING.len[0]) * hash2(row, 3.7);
  const u = px / len + hash2(row, 9.1);
  const fx = fr(u) * len, fz = fr(pz / PAVING.row) * PAVING.row;
  return { row, col: Math.floor(u), len, edge: Math.min(fx, len - fx, fz, PAVING.row - fz) };
}

/**
 * A road of long flagstones laid in rows across it (the Glyph Gorge's church street; ztryfu's DhGcxAGzOlX, where
 * each stone is a block of dim text with a black seam round it): `hw` m either side of x, `d` m long about z. Grey
 * slabs, no two the same shade, worn; the seams near black, so the text pass leaves them empty. Its sides are
 * ragged: a slab whose middle is past the road's edge is not laid, and the lawn shows there.
 */
export function pavedRoad(x: number, z: number, hw: number, d: number, y: number): Mesh {
  const m = floorMaterial(/* glsl */ `
    float row = floor(vP.y / ${PAVING.row.toFixed(3)});
    float len = mix(${PAVING.len[0].toFixed(2)}, ${PAVING.len[1].toFixed(2)}, hash(vec2(row, 3.7)));
    float shift = hash(vec2(row, 9.1));
    float u = vP.x / len + shift;
    float col = floor(u);
    // (Not laid past the road's side: by the slab's middle, each its own way, so the edge is whole stones.)
    float mid = (col + 0.5 - shift) * len;
    if (abs(mid - ${x.toFixed(2)}) > ${hw.toFixed(2)} - hash(vec2(col, row) + 5.3) * 1.1) discard;
    vec2 f = vec2(fract(u) * len, fract(vP.y / ${PAVING.row.toFixed(3)}) * ${PAVING.row.toFixed(3)});
    float edge = min(min(f.x, len - f.x), min(f.y, ${PAVING.row.toFixed(3)} - f.y));
    float seam = smoothstep(${PAVING.seam.toFixed(3)} * 0.5, ${PAVING.seam.toFixed(3)} * 0.25, edge);
    float shade = hash(vec2(col, row));
    // (Dim: under a take's light the stones are a fifth as bright as the bodies on them, as the reel's are.)
    c = mix(vec3(0.15, 0.155, 0.19), vec3(0.235, 0.24, 0.285), shade) * (0.8 + 0.3 * fbm(vP * 1.3));
    // (Worn: a stone here and there sunk and dark.)
    c *= 1.0 - 0.45 * step(0.9, hash(vec2(col, row) + 11.0));
    c *= 1.0 - seam * 0.92;
  `);
  return plane(m, x, z, (hw + 1.2) * 2, d, y);
}

/** The sea bed round the drowned city: dark blue-green silt in soft ripples, fading into the murk. */
export function seabed(x: number, z: number, w: number, d: number, y: number): Mesh {
  const m = floorMaterial(/* glsl */ `
    float ripple = 0.5 + 0.5 * sin(vP.x * 0.9 + fbm(vP * 0.2) * 6.0);
    c = mix(vec3(0.02, 0.06, 0.08), vec3(0.05, 0.12, 0.14), fbm(vP * 0.08)) * (0.8 + 0.25 * ripple);
  `);
  const p = plane(m, x, z, w, d, y);
  p.position.y = y + 0.006;
  return p;
}

/** Rounded wet cobbles in blue-grey (the drowned street), each stone catching a little light at its top. */
export function cobbleFloor(x: number, z: number, w: number, d: number, y: number, yaw = 0, tone = 1): Mesh {
  const m = floorMaterial(/* glsl */ `
    vec2 cl = cells(vP * 1.4);
    float stone = smoothstep(0.75, 0.1, cl.x);
    float gap = smoothstep(0.1, 0.0, cl.y - cl.x);
    float tone = hash(floor(vP * 1.4 + cl.x * 3.0));
    c = mix(vec3(0.16, 0.22, 0.3), vec3(0.42, 0.52, 0.64), tone * 0.6 + 0.2) * (0.35 + 0.75 * stone);
    c = mix(c, vec3(0.02, 0.04, 0.06), gap) * ${tone.toFixed(3)};
  `);
  return plane(m, x, z, w, d, y, yaw);
}

/**
 * The flat top of a floating island (Den1ausBXai's sky dock): dark cracked rock with moss, a disc of radius `r` whose
 * rim frays so it follows the rock's own edge. Laid over the island where its tree is clipped away.
 */
export function rockTop(x: number, z: number, r: number, y: number): Mesh {
  const mat = floorMaterial(/* glsl */ `
    if (length(vP - uC) / uR > 1.0 - 0.07 * fbm(vP * 1.3)) discard;
    vec2 cl = cells(vP * 0.55);
    float crack = smoothstep(0.0, 0.07, cl.y - cl.x);
    c = mix(vec3(0.045, 0.05, 0.08), vec3(0.1, 0.11, 0.15), fbm(vP * 0.35)) * (0.5 + 0.5 * crack);
    c = mix(c, vec3(0.05, 0.09, 0.06), smoothstep(0.55, 0.78, fbm(vP * 0.8 + 3.1)) * 0.7);`,
  'uniform vec2 uC; uniform float uR;', { uC: { value: new Vector2(x, z) }, uR: { value: r } });
  const m = new Mesh(new CircleGeometry(r, 48), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y + 0.012, z);
  m.receiveShadow = true;
  return m;
}

/**
 * The Pit's floor (playtest 2026-11-20): a round slab of dark cobalt stone in worn concentric courses, a glowing cyan
 * rune ring at `ring` metres (the storm wall's line), fainter runes round the middle, the rim fraying into the clouds.
 */
export function pitFloor(x: number, z: number, r: number, ring: number, y: number): Mesh {
  const mat = floorMaterial(/* glsl */ `
    vec2 d = vP - uC;
    float rr = length(d);
    if (rr / uR > 1.0 - 0.025 * fbm(vP * 1.7)) discard;
    float ang = atan(d.y, d.x);
    // Courses of stone: rings 1.6 m apart, cut into blocks along each.
    float course = fract(rr / 1.6);
    float blocks = fract(ang * (rr * 0.62 + 2.0) / 6.2831);
    float joint = smoothstep(0.0, 0.05, course) * smoothstep(0.0, 0.04, blocks) * smoothstep(1.0, 0.95, course);
    c = mix(vec3(0.05, 0.06, 0.14), vec3(0.1, 0.12, 0.24), fbm(vP * 0.4)) * (0.55 + 0.45 * joint);
    // The rune ring: a band of light with rune marks along it, pulsing slowly.
    float band = 1.0 - smoothstep(0.08, 0.32, abs(rr - uRing));
    float runes = step(0.55, fract(ang * 22.0 / 6.2831)) * (1.0 - smoothstep(0.35, 0.7, abs(rr - uRing - 0.75)));
    float glow = band + runes * 0.55;
    c += vec3(0.2, 0.85, 1.0) * glow * 0.85;
    // A faint inner circle of runes, and the centre stone.
    float inner = (1.0 - smoothstep(0.05, 0.2, abs(rr - 6.0))) * 0.35 + (1.0 - smoothstep(0.05, 0.2, abs(rr - 1.2))) * 0.3;
    c += vec3(0.35, 0.3, 1.0) * inner;`,
  'uniform vec2 uC; uniform float uR; uniform float uRing;', { uC: { value: new Vector2(x, z) }, uR: { value: r }, uRing: { value: ring } });
  const m = new Mesh(new CircleGeometry(r, 96), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y + 0.012, z);
  m.receiveShadow = true;
  return m;
}

/**
 * Worn tavern planks, dark with soot and spilt ale. The floor is unlit, so the firelight is painted on: each pool
 * (x, z, radius, strength) brightens and warms the boards round a hearth or a chandelier (at most four).
 */
export function plankFloor(x: number, z: number, w: number, d: number, y: number, pools: Array<[number, number, number, number]> = []): Mesh {
  const P = [0, 1, 2, 3].map((i) => new Vector4(...(pools[i] ?? [0, 0, 1, 0])));
  const m = floorMaterial(/* glsl */ `
    float row = floor(vP.y / 0.32);
    float along = vP.x + hash(vec2(row, 3.0)) * 7.0;
    float board = floor(along / 2.4);
    float tone = hash(vec2(row, board));
    float grain = fbm(vec2(along * 1.6, vP.y * 18.0));
    c = mix(vec3(0.07, 0.04, 0.025), vec3(0.15, 0.085, 0.045), tone * 0.6 + grain * 0.4);
    float seam = smoothstep(0.035, 0.0, fract(vP.y / 0.32) * 0.32) + smoothstep(0.03, 0.0, fract(along / 2.4) * 2.4);
    c *= 1.0 - min(seam, 1.0) * 0.6;
    c *= 0.75 + 0.25 * fbm(vP * 0.4);
    float lit = 0.0;
    for (int i = 0; i < 4; i++) { vec2 q = (vP - uPools[i].xy) / uPools[i].z; lit += uPools[i].w * exp(-dot(q, q) * 2.0); }
    c *= 0.6 + lit;
    c += vec3(0.09, 0.035, 0.0) * lit * lit;`,
  'uniform vec4 uPools[4];', { uPools: { value: P } });
  return plane(m, x, z, w, d, y);
}

/**
 * The dark round an interior realm (the tavern, the crypt): a sphere seen from inside in the room's fog colour, so
 * past the walls there is only shadow, not the renderer's clear colour or the island's cloud sea far below.
 */
export function darkHollow(x: number, y: number, z: number, r: number, color: number): Mesh {
  const m = new Mesh(new SphereGeometry(r, 24, 12), new MeshBasicMaterial({ color, side: BackSide, fog: false }));
  m.position.set(x, y, z);
  m.renderOrder = -1;
  return m;
}

/**
 * The Lune Quarter's floors as one ground (they were four rectangles meeting in straight seams): flagstones in the
 * court, cobbles down Bucket Street, purple-cracked flagstones in the castle yard, snow in the chapel's quarter. Where
 * two meet they blend over several metres along a wandering, noise-warped border, and they fray out onto the plaza's
 * porcelain in patches. Rectangles are [x0, x1, z0, z1]; nothing is drawn outside them (the void) or in the moat.
 */
export function quarterFloor(r: { court: readonly number[]; street: readonly number[]; yard: readonly number[]; snow: readonly number[]; plaza: readonly number[]; moat: readonly number[] }, y: number): Mesh {
  const v4 = (a: readonly number[]) => new Vector4(a[0], a[1], a[2], a[3]);
  const x0 = Math.min(r.court[0], r.street[0], r.yard[0], r.snow[0], r.plaza[0]), x1 = Math.max(r.court[1], r.street[1], r.yard[1], r.snow[1], r.plaza[1]);
  const z0 = Math.min(r.court[2], r.street[2], r.yard[2], r.snow[2], r.plaza[2]), z1 = Math.max(r.court[3], r.street[3], r.yard[3], r.snow[3], r.plaza[3]);
  const m = floorMaterial(/* glsl */ `
    // Inside the quarters only (raw position: the edges over the void stay where the colliders are).
    float inside = min(min(sdRect(vP, uCourt), sdRect(vP, uStreet)), min(min(sdRect(vP, uYard), sdRect(vP, uSnow)), sdRect(vP, uPlaza)));
    if (inside > 0.0 || sdRect(vP, uMoat) < 0.0) discard;
    // Each ground's share: inside its own rectangle, fading across a border warped by noise.
    vec2 q = vP + (vec2(fbm(vP * 0.045), fbm(vP * 0.045 + 17.0)) - 0.5) * 16.0;
    float B = 5.0;
    float wC = 1.0 - smoothstep(-B, B, sdRect(q, uCourt));
    float wS = 1.0 - smoothstep(-B, B, sdRect(q, uStreet));
    float wY = 1.0 - smoothstep(-B, B, sdRect(q, uYard));
    float wN = 1.0 - smoothstep(-B, B, sdRect(q, uSnow));
    float sum = wC + wS + wY + wN;
    // On the plaza: the grounds fray out over the porcelain in patches, then stop.
    if (sdRect(vP, uPlaza) < 0.0 && sum < fbm(vP * 0.9 + 3.0) * 1.1 + 0.05) discard;
    sum = max(sum, 1e-3);
    c = (flagstone(vP, vec3(0.45, 0.15, 0.9)) * wC + cobble(vP) * wS + flagstone(vP, vec3(0.3, 0.1, 0.6)) * wY + snow(vP) * wN) / sum;`,
  /* glsl */ `
    uniform vec4 uCourt; uniform vec4 uStreet; uniform vec4 uYard; uniform vec4 uSnow; uniform vec4 uPlaza; uniform vec4 uMoat;
    ${GLSL_SDRECT}
    vec3 flagstone(vec2 p, vec3 glow) {
      vec2 cl = cells(p * 0.55);
      float seam = smoothstep(0.06, 0.0, cl.y - cl.x);
      float stone = hash(floor(p * 0.55 + cl.x));
      vec3 c = mix(vec3(0.06, 0.07, 0.13), vec3(0.13, 0.14, 0.24), stone) * (0.75 + 0.35 * fbm(p * 0.9));
      c *= 1.0 - seam * 0.7;
      float crack = smoothstep(0.03, 0.0, abs(fbm(p * 0.25) - 0.5)) * 0.8;
      return c + glow * (seam * 0.25 + crack * 0.35);
    }
    vec3 cobble(vec2 p) {
      vec2 cl = cells(p * 1.4);
      float stone = smoothstep(0.75, 0.1, cl.x);
      float gap = smoothstep(0.1, 0.0, cl.y - cl.x);
      float tone = hash(floor(p * 1.4 + cl.x * 3.0));
      vec3 c = mix(vec3(0.16, 0.22, 0.3), vec3(0.42, 0.52, 0.64), tone * 0.6 + 0.2) * (0.35 + 0.75 * stone);
      return mix(c, vec3(0.02, 0.04, 0.06), gap);
    }
    vec3 snow(vec2 p) {
      float drift = fbm(p * 0.12);
      vec3 c = mix(vec3(0.24, 0.3, 0.46), vec3(0.5, 0.57, 0.76), drift) * (0.82 + 0.18 * fbm(p * 1.1));
      float sparkle = step(0.985, hash(floor(p * 18.0))) * (0.5 + 0.5 * sin(dot(cameraPosition.xz, vec2(3.1, 2.3)) + hash(floor(p * 18.0)) * 40.0));
      return c + vec3(0.6, 0.7, 0.9) * sparkle;
    }`,
  { uCourt: { value: v4(r.court) }, uStreet: { value: v4(r.street) }, uYard: { value: v4(r.yard) }, uSnow: { value: v4(r.snow) }, uPlaza: { value: v4(r.plaza) }, uMoat: { value: v4(r.moat) } });
  // (3 cm over the plaza's porcelain mirror, so the frayed patches lie on it without flickering into it far off.)
  return plane(m, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, y + 0.03);
}
