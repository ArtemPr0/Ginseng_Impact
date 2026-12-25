import { describe, expect, it } from 'vitest';
import { AdditiveBlending, Group, Matrix4, Quaternion, Vector3 } from 'three';
import { Scars, Slabs, Slashes } from './SmallMagicFx';

/** How bright cut `s` of `cuts` is drawn (0..1). */
const lit = (cuts: Slashes, s = 0) => (cuts.mesh.geometry.attributes.aA.array as Float32Array)[s * 6];

describe('Slashes: a cut may hold before it fades (round 11: the cracks in the air stay until the blow)', () => {
  const a = new Vector3(0, 1, 0), b = new Vector3(1, 2, 0);
  it('with no hold a cut fades from its birth, as Crimson Domain\'s always did', () => {
    const cuts = new Slashes('t', 0xffffff, 4);
    cuts.cut(a, b, 0.4);
    cuts.update(0.1);
    expect(lit(cuts)).toBeCloseTo(0.75 * 0.75, 5);
    cuts.update(0.1);
    expect(lit(cuts)).toBeCloseTo(0.25, 5);
    expect(cuts.live).toBe(1);
    cuts.update(0.25);
    expect(lit(cuts)).toBe(0);
    expect(cuts.live).toBe(0);
  });
  it('with a hold it stays whole for that long, then fades over its life', () => {
    const cuts = new Slashes('t', 0xffffff, 4);
    cuts.cut(a, b, 0.4, 1);
    for (let i = 0; i < 9; i++) { cuts.update(0.1); expect(lit(cuts), `at ${(i + 1) / 10} s`).toBeCloseTo(1, 5); }
    cuts.update(0.3);
    // (0.2 s into a 0.4 s fade.)
    expect(lit(cuts)).toBeCloseTo(0.25, 5);
    expect(cuts.live).toBe(1);
    cuts.update(0.3);
    expect(lit(cuts)).toBe(0);
    expect(cuts.live).toBe(0);
  });
  it('a cut tapers to a point at each end unless asked to keep its width (a crack is a line, not a sliver)', () => {
    const widths = (cuts: Slashes) => Array.from((cuts.mesh.geometry.attributes.aW.array as Float32Array).slice(0, 6));
    expect(widths(new Slashes('t', 0xffffff, 2))).toEqual([expect.closeTo(0.08, 5), expect.closeTo(0.08, 5), 1, 1, expect.closeTo(0.08, 5), expect.closeTo(0.08, 5)]);
    expect(widths(new Slashes('t', 0xffffff, 2, 0.02, 1))).toEqual([1, 1, 1, 1, 1, 1]);
  });
  it('a slot taken again forgets the hold of the cut it held before', () => {
    const cuts = new Slashes('t', 0xffffff, 1);
    cuts.cut(a, b, 0.4, 5);
    cuts.cut(a, b, 0.4);
    cuts.update(0.5);
    expect(cuts.live).toBe(0);
  });
});

describe('Slabs: plates of turf torn up (Worldbreaker)', () => {
  it('one draw of boxes, moss on the top face and earth on the others', () => {
    const slabs = new Slabs('worldbreak-slabs', 12);
    expect(slabs.mesh.count).toBe(12);
    expect(slabs.mesh.name).toBe('worldbreak-slabs');
    expect(slabs.mesh.material.vertexColors).toBe(true);
    const g = slabs.mesh.geometry, col = g.attributes.color, nor = g.attributes.normal;
    let green = 0, brown = 0;
    for (let i = 0; i < col.count; i++) {
      const top = nor.getY(i) > 0.9;
      // Moss: more green than red. Earth: more red than blue.
      if (top) { expect(col.getY(i)).toBeGreaterThan(col.getX(i) * 1.5); green++; }
      else { expect(col.getX(i)).toBeGreaterThan(col.getZ(i)); expect(col.getY(i)).toBeLessThan(col.getX(i)); brown++; }
    }
    expect(green).toBe(4);
    expect(brown).toBe(20);
  });
  it('nothing shows until a slab is placed; placed, it is the size asked, turned and tipped', () => {
    const slabs = new Slabs('s', 3);
    const m = new Matrix4(), p = new Vector3(), q = new Quaternion(), s = new Vector3();
    // (Shrunk to nothing: a box of no size draws no pixel.)
    const gone = (i: number) => { slabs.mesh.getMatrixAt(i, m); return m.elements[0] === 0 && m.elements[5] === 0 && m.elements[10] === 0; };
    for (let i = 0; i < 3; i++) expect(gone(i)).toBe(true);
    slabs.place(1, new Vector3(4, 1, -2), Math.PI / 2, 0.6, 0, 3, 0.4, 2);
    slabs.mesh.getMatrixAt(1, m);
    m.decompose(p, q, s);
    expect(p.toArray()).toEqual([4, 1, -2]);
    expect(s.x).toBeCloseTo(3, 5); expect(s.y).toBeCloseTo(0.4, 5); expect(s.z).toBeCloseTo(2, 5);
    // Its top no longer faces straight up: tipped 0.6 rad.
    const up = new Vector3(0, 1, 0).applyQuaternion(q);
    expect(Math.acos(up.y)).toBeCloseTo(0.6, 4);
    // Turned to face along +z (yaw π/2): its width lies across, along x, and its depth along z (tipped with it).
    const wide = new Vector3(1, 0, 0).applyQuaternion(q);
    expect(Math.abs(wide.x)).toBeCloseTo(1, 4);
    const deep = new Vector3(0, 0, 1).applyQuaternion(q);
    expect(Math.hypot(deep.x, 0)).toBeCloseTo(0, 4);
    expect(deep.z).toBeCloseTo(Math.cos(0.6), 4);
    // Facing +x instead, its depth runs along x.
    slabs.place(2, new Vector3(), 0, 0, 0, 3, 0.4, 2);
    slabs.mesh.getMatrixAt(2, m);
    m.decompose(p, q, s);
    expect(new Vector3(0, 0, 1).applyQuaternion(q).x).toBeCloseTo(1, 4);
    expect(gone(1)).toBe(false);
    slabs.hide(1);
    expect(gone(1)).toBe(true);
  });
  it('is taken out of the scene whole', () => {
    const scene = new Group(), slabs = new Slabs('s', 2);
    scene.add(slabs.mesh);
    slabs.dispose();
    expect(scene.children).toHaveLength(0);
  });
});

describe('Scars: the glowing gash a spell leaves on the ground (Convergence)', () => {
  const flat = () => 0;
  it('lies flat just over the ground, added over it, never writing depth', () => {
    const scars = new Scars('convergence-scars', 0xb45cff, 8, 6, 1.5);
    expect(scars.mesh.name).toBe('convergence-scars');
    expect(scars.mesh.material.blending).toBe(AdditiveBlending);
    expect(scars.mesh.material.depthWrite).toBe(false);
    expect(scars.mesh.material.transparent).toBe(true);
    scars.add(new Vector3(3, 0, 5), Math.PI / 2, 4, 2);
    scars.update(0.016, flat);
    const m = new Matrix4(), p = new Vector3(), q = new Quaternion(), s = new Vector3();
    scars.mesh.getMatrixAt(0, m);
    m.decompose(p, q, s);
    expect(p.x).toBeCloseTo(3, 5); expect(p.z).toBeCloseTo(5, 5);
    expect(p.y).toBeGreaterThan(0.02); expect(p.y).toBeLessThan(0.15);
    // Flat: its normal is straight up. Its length (4 m) runs along its heading, +z.
    scars.mesh.geometry.computeBoundingBox();
    expect(scars.mesh.geometry.boundingBox!.max.y - scars.mesh.geometry.boundingBox!.min.y).toBeLessThan(1e-6);
    const along = new Vector3(1, 0, 0).applyQuaternion(q);
    expect(along.z).toBeCloseTo(1, 4);
    expect(s.x).toBeCloseTo(4, 5); expect(s.z).toBeCloseTo(2, 5);
  });
  it('glows for its time, fades, and is gone', () => {
    const scars = new Scars('s', 0xb45cff, 8, 6, 1.5);
    const glow = () => (scars.mesh.geometry.attributes.aGlow.array as Float32Array)[0];
    expect(scars.live).toBe(0);
    scars.add(new Vector3(0, 0, 0), 0, 3, 2);
    scars.update(0.5, flat);
    expect(glow()).toBeCloseTo(1, 5);
    expect(scars.live).toBe(1);
    scars.update(5, flat);
    expect(glow()).toBeCloseTo(1, 5);
    scars.update(1.25, flat);
    // (0.75 s into the 1.5 s fade.)
    expect(glow()).toBeGreaterThan(0.2);
    expect(glow()).toBeLessThan(0.8);
    scars.update(1, flat);
    expect(glow()).toBe(0);
    expect(scars.live).toBe(0);
  });
  it('a fresh scar comes up fast, not all at once', () => {
    const scars = new Scars('s', 0xb45cff, 2, 6, 1.5);
    scars.add(new Vector3(0, 0, 0), 0, 3, 2);
    scars.update(0.02, flat);
    const g = (scars.mesh.geometry.attributes.aGlow.array as Float32Array)[0];
    expect(g).toBeGreaterThan(0);
    expect(g).toBeLessThan(1);
  });
  it('is set back on the ground for its first second, so a trench dug under it late takes it down with it', () => {
    const scars = new Scars('s', 0xb45cff, 2, 6, 1.5);
    let ground = 0;
    const y = () => { const m = new Matrix4(), p = new Vector3(); scars.mesh.getMatrixAt(0, m); p.setFromMatrixPosition(m); return p.y; };
    scars.add(new Vector3(0, 0, 0), 0, 3, 2);
    scars.update(0.1, () => ground);
    const before = y();
    ground = -1.4;
    scars.update(0.1, () => ground);
    expect(y()).toBeCloseTo(before - 1.4, 5);
    // After that it lies where it is (no more asking the ground every frame).
    scars.update(1, () => ground);
    ground = 3;
    scars.update(0.1, () => ground);
    expect(y()).toBeCloseTo(before - 1.4, 5);
  });
  it('when all its places are taken the oldest scar is written over', () => {
    const scars = new Scars('s', 0xb45cff, 2, 6, 1.5);
    for (let i = 0; i < 3; i++) scars.add(new Vector3(i * 10, 0, 0), 0, 3, 2);
    scars.update(0.1, flat);
    expect(scars.live).toBe(2);
    const m = new Matrix4(), p = new Vector3();
    scars.mesh.getMatrixAt(0, m);
    expect(p.setFromMatrixPosition(m).x).toBeCloseTo(20, 5);
  });
});
