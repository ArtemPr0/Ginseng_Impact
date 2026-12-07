import { describe, expect, it } from 'vitest';
import { BoxGeometry, BufferAttribute, BufferGeometry, Float32BufferAttribute, InterleavedBuffer, InterleavedBufferAttribute, PerspectiveCamera, Plane, Vector2, Vector3 } from 'three';
import { cutGrid, cutSide, screenLinePlane, splitGeometry, triArea } from './Cleave';
import type { GridFootprint } from '../world/Colliders';

const area = (g: BufferGeometry | null) => (g ? triArea(g) : 0);

describe('screenLinePlane', () => {
  const cam = new PerspectiveCamera(60, 16 / 9, 0.1, 500);
  cam.position.set(0, 2, 10); cam.lookAt(0, 2, 0); cam.updateMatrixWorld();

  it('a level line across the middle of the screen is a level plane through the eye', () => {
    const p = screenLinePlane(cam, new Vector2(-0.8, 0), new Vector2(0.8, 0));
    expect(Math.abs(p.normal.y)).toBeGreaterThan(0.99);
    expect(p.distanceToPoint(new Vector3(0, 2, 0))).toBeCloseTo(0, 5);
    expect(p.distanceToPoint(cam.position)).toBeCloseTo(0, 5);
  });

  it('a vertical line is a vertical plane along the view', () => {
    const p = screenLinePlane(cam, new Vector2(0.5, -0.9), new Vector2(0.5, 0.9));
    expect(Math.abs(p.normal.y)).toBeLessThan(0.01);
    expect(p.distanceToPoint(cam.position)).toBeCloseTo(0, 5);
  });

  it('a line drawn right to left is the same plane as left to right', () => {
    const a = screenLinePlane(cam, new Vector2(-0.5, 0.2), new Vector2(0.5, -0.1));
    const b = screenLinePlane(cam, new Vector2(0.5, -0.1), new Vector2(-0.5, 0.2));
    expect(Math.abs(a.normal.dot(b.normal))).toBeCloseTo(1, 5);
  });
});

describe('cutSide', () => {
  it('the cut-off part is the side the plane faces up to (the top of a house)', () => {
    const p = new Plane(new Vector3(0.2, -0.9, 0).normalize(), 3);
    const n = cutSide(p, new Vector3(0, 0, 10));
    expect(n.y).toBeGreaterThan(0);
  });

  it('a vertical cut sends off the side away from the caster', () => {
    const p = new Plane().setFromNormalAndCoplanarPoint(new Vector3(1, 0, 0), new Vector3(5, 0, 0));
    expect(cutSide(p, new Vector3(0, 0, 0)).x).toBeGreaterThan(0);
    expect(cutSide(p, new Vector3(9, 0, 0)).x).toBeLessThan(0);
  });
});

describe('splitGeometry', () => {
  it('cuts a box in two along a level plane: the areas add up, each half on its side', () => {
    const box = new BoxGeometry(2, 2, 2); // y from -1 to 1
    const whole = triArea(box.toNonIndexed());
    const plane = new Plane(new Vector3(0, 1, 0), -0.25); // y = 0.25
    const { front, back } = splitGeometry(box, plane);
    expect(front && back).toBeTruthy();
    expect(area(front) + area(back)).toBeCloseTo(whole, 4);
    // Above y = 0.25: the top face (4) plus four side strips 2 x 0.75.
    expect(area(front)).toBeCloseTo(4 + 4 * 2 * 0.75, 4);
    const ys = (g: BufferGeometry) => Array.from({ length: g.attributes.position.count }, (_, i) => g.attributes.position.getY(i));
    expect(Math.min(...ys(front!))).toBeGreaterThanOrEqual(0.25 - 1e-6);
    expect(Math.max(...ys(back!))).toBeLessThanOrEqual(0.25 + 1e-6);
  });

  it('a mesh wholly on one side comes back whole on that side and nothing on the other', () => {
    const box = new BoxGeometry(1, 1, 1).translate(0, 5, 0);
    const { front, back } = splitGeometry(box, new Plane(new Vector3(0, 1, 0), 0));
    expect(back).toBeNull();
    expect(area(front)).toBeCloseTo(6, 4);
  });

  it('interpolates uvs and normals at the cut', () => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 2, 0, 0, 0, 2, 0], 3));
    g.setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    const { front } = splitGeometry(g, new Plane(new Vector3(1, 0, 0), -1)); // x >= 1
    const pos = front!.attributes.position, uv = front!.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      expect(pos.getX(i)).toBeGreaterThanOrEqual(1 - 1e-6);
      expect(uv.getX(i)).toBeCloseTo(pos.getX(i) / 2, 5);
      expect(uv.getY(i)).toBeCloseTo(pos.getY(i) / 2, 5);
    }
    expect(front!.attributes.normal.getZ(0)).toBeCloseTo(1, 5);
  });
});

describe('splitGeometry on a real (optimised) model', () => {
  it('reads quantized, normalized positions as metres, not raw integers', () => {
    const g = new BufferGeometry();
    // A triangle from (0,0,0) to (1,0,0) to (0,1,0), stored as normalized int16.
    g.setAttribute('position', new BufferAttribute(new Int16Array([0, 0, 0, 32767, 0, 0, 0, 32767, 0]), 3, true));
    const { front, back } = splitGeometry(g, new Plane(new Vector3(1, 0, 0), -0.5));
    const xs = (h: BufferGeometry) => Array.from({ length: h.attributes.position.count }, (_, i) => h.attributes.position.getX(i));
    expect(Math.max(...xs(front!))).toBeCloseTo(1, 3);
    expect(Math.max(...xs(back!))).toBeCloseTo(0.5, 3);
  });

  it('reads interleaved attributes', () => {
    const buf = new InterleavedBuffer(new Float32Array([0, 0, 0, 9, 2, 0, 0, 9, 0, 2, 0, 9]), 4);
    const g = new BufferGeometry();
    g.setAttribute('position', new InterleavedBufferAttribute(buf, 3, 0));
    const { front } = splitGeometry(g, new Plane(new Vector3(1, 0, 0), -1));
    expect(front!.attributes.position.getX(0)).toBeGreaterThanOrEqual(1 - 1e-6);
    expect(Math.abs(front!.attributes.position.getZ(0))).toBeLessThan(1e-6);
  });

  it('keeps each triangle in its material group', () => {
    const box = new BoxGeometry(2, 2, 2); // six groups, one per face
    const { front } = splitGeometry(box, new Plane(new Vector3(0, 1, 0), 0));
    const mats = new Set(front!.groups.map((gr) => gr.materialIndex));
    // The top face (group 2) and the four sides are above y = 0.
    expect(mats.has(2)).toBe(true);
    expect(mats.has(0)).toBe(true);
    expect(mats.has(3)).toBe(false);
    const counted = front!.groups.reduce((n, gr) => n + gr.count, 0);
    expect(counted).toBe(front!.attributes.position.count);
  });
});

describe('cutGrid', () => {
  // A 4 x 4 m grid of 1 m cells, 8 m tall (bins of 0.1 m), feet at y = 2.
  const grid = (): GridFootprint => {
    const data = new Uint8Array(16 * 3);
    for (let i = 0; i < 16; i++) { data[i * 3] = 0; data[i * 3 + 1] = 255; data[i * 3 + 2] = 80; }
    return { kind: 'grid', id: 't', x: 10, z: 0, rotY: 0, base: 2, minX: -2, minZ: -2, cell: 1, nx: 4, nz: 4, unit: 0.1, data, r: 3, top: 10 };
  };

  it('a level cut at y = 6 lowers every column to 4 m above the feet', () => {
    const plane = new Plane(new Vector3(0, 1, 0), -6);
    const out = cutGrid(grid(), plane, new Vector3(0, 1, 0));
    for (let i = 0; i < 16; i++) expect(out.data[i * 3 + 2]).toBe(40);
    expect(out.top).toBeCloseTo(6, 5);
  });

  it('a slanted cut lowers one side more than the other', () => {
    const plane = new Plane().setFromNormalAndCoplanarPoint(new Vector3(0.3, 1, 0).normalize(), new Vector3(10, 6, 0));
    const out = cutGrid(grid(), plane, new Vector3(0, 1, 0));
    const at = (i: number, k: number) => out.data[(k * 4 + i) * 3 + 2];
    expect(at(0, 0)).toBeGreaterThan(at(3, 0));
  });

  it('an upright cut empties the columns on the far side and keeps the near ones whole', () => {
    const plane = new Plane().setFromNormalAndCoplanarPoint(new Vector3(1, 0, 0), new Vector3(10, 0, 0));
    const out = cutGrid(grid(), plane, new Vector3(1, 0, 0));
    const at = (i: number) => out.data[i * 3 + 2];
    expect(at(0)).toBe(80); expect(at(1)).toBe(80);
    expect(at(2)).toBe(0); expect(at(3)).toBe(0);
  });

  it('a level cut through the open passage of an arch leaves the passage open', () => {
    const g = grid();
    // Cell 0: stone up to 1 m (low 10), open from 1 m to 4 m (bottom 40), the vault above to 8 m.
    g.data[0] = 10; g.data[1] = 40; g.data[2] = 80;
    const out = cutGrid(g, new Plane(new Vector3(0, 1, 0), -4.5), new Vector3(0, 1, 0)); // cut at 2.5 m over the feet
    expect(out.data[2]).toBe(10);
    expect(out.data[1]).toBe(255);
  });

  it('leaves the original untouched', () => {
    const g = grid();
    cutGrid(g, new Plane(new Vector3(0, 1, 0), -6), new Vector3(0, 1, 0));
    expect(g.data[2]).toBe(80);
  });
});
