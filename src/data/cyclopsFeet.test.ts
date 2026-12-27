import { describe, expect, it } from 'vitest';
import { MODELS } from './models';

/** (No node typings in this project: the one call these checks need, typed by hand.) */
const fs = (await import('node:fs' as string)) as { readFileSync(path: string): Uint8Array };

/**
 * The Cyclops's body as its file holds it (bind pose, model units: 1.7 tall, facing +z, his left at +x).
 * The fifth look, 2026-12-27: "the feet mesh of the cyclops didn't render fully". His right leg was an open tube to
 * the floor with no foot (it went with the stone he was generated standing on), and the left sole was a fan of
 * triangles smeared across the texture, with ledges of that stone behind the heel.
 */
function body(file: string) {
  const b = fs.readFileSync(`public/models/${file}`);
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const jsonLen = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + jsonLen)));
  const bin = 20 + jsonLen + 8;
  const read = (index: number): number[][] => {
    const a = json.accessors[index], bv = json.bufferViews[a.bufferView];
    const size = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 } as Record<string, number>)[a.type];
    const bytes = ({ 5121: 1, 5123: 2, 5125: 4, 5126: 4 } as Record<number, number>)[a.componentType];
    const stride = bv.byteStride ?? size * bytes, at = bin + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const get = (o: number) => (a.componentType === 5126 ? view.getFloat32(o, true) : a.componentType === 5125 ? view.getUint32(o, true) : a.componentType === 5123 ? view.getUint16(o, true) : view.getUint8(o));
    const out: number[][] = [];
    for (let i = 0; i < a.count; i++) { const row: number[] = []; for (let c = 0; c < size; c++) row.push(get(at + i * stride + c * bytes)); out.push(row); }
    return out;
  };
  const prim = json.meshes[0].primitives[0];
  const pos = read(prim.attributes.POSITION), uv = read(prim.attributes.TEXCOORD_0), idx = read(prim.indices).map((r) => r[0]);
  const joints = [read(prim.attributes.JOINTS_0), read(prim.attributes.JOINTS_1)], weights = [read(prim.attributes.WEIGHTS_0), read(prim.attributes.WEIGHTS_1)];
  const names: string[] = json.skins[0].joints.map((n: number) => json.nodes[n].name);
  const tris: number[][] = [];
  for (let t = 0; t < idx.length; t += 3) tris.push([idx[t], idx[t + 1], idx[t + 2]]);
  return { pos, uv, tris, joints, weights, names };
}

const m = body(MODELS.cyclops.file);
/** The legs below the knee: his left is +x. (The knees are at 0.51, the ankles at 0.155.) */
const KNEE = 0.5, ANKLE = 0.155;
const side = (tri: number[]) => Math.sign(tri.reduce((s, v) => s + m.pos[v][0], 0));
const top = (tri: number[]) => Math.max(...tri.map((v) => m.pos[v][1]));
const leg = (sgn: number, under = KNEE) => m.tris.filter((tri) => side(tri) === sgn && top(tri) < under);
const area = (tri: number[]) => {
  const [a, b, c] = tri.map((v) => m.pos[v]);
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
};
/** Edges with one triangle only (seams in the texture welded by place): where a surface is open. */
const openEdges = (tris: number[][]) => {
  const key = (v: number) => m.pos[v].map((x) => Math.round(x * 1e4)).join(',');
  const uses = new Map<string, { n: number; y: number }>();
  for (const tri of tris) for (let e = 0; e < 3; e++) {
    const a = tri[e], b = tri[(e + 1) % 3], ka = key(a), kb = key(b);
    if (ka === kb) continue;
    const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`, u = uses.get(k);
    if (u) u.n++; else uses.set(k, { n: 1, y: Math.max(m.pos[a][1], m.pos[b][1]) });
  }
  return [...uses.values()].filter((u) => u.n === 1);
};

describe('the Cyclops stands on two feet (the fifth look: "can you fix the feet of that model?")', () => {
  it('neither foot is open underneath: no hole in the skin from the ankle down', () => {
    for (const sgn of [1, -1]) expect(openEdges(leg(sgn)).filter((e) => e.y < ANKLE).length, sgn > 0 ? 'left' : 'right').toBe(0);
  });

  it('both feet stand on the same floor', () => {
    const floor = (sgn: number) => Math.min(...leg(sgn).flat().map((v) => m.pos[v][1]));
    expect(Math.abs(floor(1) - floor(-1))).toBeLessThan(0.004);
  });

  it('the right foot is a foot as the left is: as long, and as much skin below the knee', () => {
    const reach = (sgn: number) => { const z = leg(sgn, ANKLE).flat().map((v) => m.pos[v][2]); return Math.max(...z) - Math.min(...z); };
    const skin = (sgn: number) => leg(sgn).reduce((s, tri) => s + area(tri), 0);
    expect(reach(1)).toBeGreaterThan(0.25);
    expect(reach(-1) / reach(1)).toBeGreaterThan(0.9);
    expect(reach(-1) / reach(1)).toBeLessThan(1.1);
    expect(skin(-1) / skin(1)).toBeGreaterThan(0.9);
    expect(skin(-1) / skin(1)).toBeLessThan(1.1);
  });

  it('no sole is a fan smeared across the texture (the pale ridged sheets under the left foot)', () => {
    // A triangle's reach in the texture against its size on the body: skin runs near 0.27, the old cap's fan past 1.2.
    const smeared = [...leg(1, ANKLE), ...leg(-1, ANKLE)].filter((tri) => {
      let worst = 0;
      for (let e = 0; e < 3; e++) {
        const a = tri[e], b = tri[(e + 1) % 3];
        const d3 = Math.hypot(...m.pos[a].map((x, k) => x - m.pos[b][k])), d2 = Math.hypot(m.uv[a][0] - m.uv[b][0], m.uv[a][1] - m.uv[b][1]);
        if (d3 > 1e-4) worst = Math.max(worst, d2 / d3);
      }
      return worst > 1.2 && area(tri) > 1e-5;
    });
    expect(smeared.length).toBe(0);
  });

  it('nothing of the stone he stood on is left behind the heels (level scraps under the ankle, facing up)', () => {
    for (const sgn of [1, -1]) {
      const floor = Math.min(...leg(sgn).flat().map((v) => m.pos[v][1]));
      // (Behind the ankle, at -0.19: the tops of his toes lie as flat and as low, and are his.)
      const ledges = leg(sgn, floor + 0.025).filter((tri) => {
        const [a, b, c] = tri.map((v) => m.pos[v]);
        if ((a[2] + b[2] + c[2]) / 3 > -0.23) return false;
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const ny = (u[2] * w[0] - u[0] * w[2]) / (Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) || 1);
        return ny > 0.8 && area(tri) > 1e-5;
      });
      expect(ledges.length, sgn > 0 ? 'left' : 'right').toBe(0);
    }
  });

  it('each lower leg moves with its own bones: nothing below a knee is skinned to the other leg', () => {
    for (const sgn of [1, -1]) {
      const other = sgn > 0 ? 'Right' : 'Left';
      const wrong = new Set<string>();
      for (const v of new Set(leg(sgn, 0.3).flat())) for (let set = 0; set < 2; set++) for (let c = 0; c < 4; c++) {
        if (m.weights[set][v][c] > 0.02 && m.names[m.joints[set][v][c]].includes(other)) wrong.add(m.names[m.joints[set][v][c]]);
      }
      expect([...wrong], sgn > 0 ? 'left' : 'right').toEqual([]);
    }
  });

  it('the body is still his: the same height, the same rig, about as many triangles', () => {
    const ys = m.pos.map((p) => p[1]);
    expect(Math.max(...ys)).toBeCloseTo(1.7, 2);
    expect(Math.min(...ys)).toBeLessThan(0.08);
    expect(m.names.length).toBe(70);
    expect(m.tris.length).toBeGreaterThan(14500);
    expect(m.tris.length).toBeLessThan(16500);
  });
});
