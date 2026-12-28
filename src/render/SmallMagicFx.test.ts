import { describe, expect, it } from 'vitest';
import { AdditiveBlending, Group, Matrix4, Quaternion, ShaderChunk, ShaderLib, Vector3 } from 'three';
import { Rocks, Scars, Slabs, Slashes, emberOf } from './SmallMagicFx';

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
    expect(p.y).toBeGreaterThan(0.02); expect(p.y).toBeLessThan(0.3);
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

describe('Rocks: seams of light between them (Gather, 2026-12-28: the light shows only in the cracks between the rocks)', () => {
  const chunks = ShaderChunk as unknown as Record<string, string>;
  const resolve = (src: string): string => src.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (_m, name: string) => {
    const c = chunks[name];
    if (c === undefined) throw new Error('missing chunk ' + name);
    return resolve(c);
  });
  const balance = (s: string, open: string, close: string) => s.split(open).length - s.split(close).length;
  const compiled = (rocks: Rocks) => {
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
    (rocks.mesh.material.onBeforeCompile as unknown as (s: typeof shader, r: null) => void)(shader, null);
    return { uniforms: shader.uniforms, vert: resolve(shader.vertexShader), frag: resolve(shader.fragmentShader) };
  };
  const matrix = (rocks: Rocks, i: number) => { const m = new Matrix4(); rocks.mesh.getMatrixAt(i, m); return m; };

  it('a rock is turned by an axis-angle vector (a tumbling boulder) or by a quaternion (a rock set in the crust)', () => {
    const rocks = new Rocks('t', 2);
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.7);
    rocks.place(0, new Vector3(1, 2, 3), new Vector3(0, 0, 0.7), 2);
    rocks.place(1, new Vector3(1, 2, 3), q, 2);
    const a = matrix(rocks, 0).elements, b = matrix(rocks, 1).elements;
    for (let i = 0; i < 16; i++) expect(b[i]).toBeCloseTo(a[i], 6);
    const at = new Vector3(), turn = new Quaternion(), size = new Vector3();
    matrix(rocks, 1).decompose(at, turn, size);
    expect(at.toArray()).toEqual([1, 2, 3]);
    expect(turn.angleTo(q)).toBeLessThan(1e-6);
  });
  it('with no seam asked for, the stone is the stock material (the other spells\' rocks are untouched)', () => {
    const plain = new Rocks('t', 1);
    const c = compiled(plain);
    expect(c.vert).toBe(resolve(ShaderLib.standard.vertexShader));
    expect(c.frag).toBe(resolve(ShaderLib.standard.fragmentShader));
    expect(plain.mesh.userData.seam).toBeUndefined();
  });
  it('with a seam, the rock glows where it is nearer the ball\'s middle than the seam: its patch sits in the standard shader, whole', () => {
    const rocks = new Rocks('t', 1, true);
    const c = compiled(rocks);
    const stockV = resolve(ShaderLib.standard.vertexShader), stockF = resolve(ShaderLib.standard.fragmentShader);
    for (const [mine, stock] of [[c.vert, stockV], [c.frag, stockF]]) {
      expect(mine).not.toMatch(/#include/);
      expect(mine.length).toBeGreaterThan(stock.length);
      expect(balance(mine, '{', '}')).toBe(balance(stock, '{', '}'));
      expect(balance(mine, '(', ')')).toBe(balance(stock, '(', ')'));
    }
    // The vertex stage hands on where the rock's surface is in the world (through the instance's own matrix)…
    expect(c.vert).toMatch(/varying vec3 vSeamAt;/);
    expect(c.vert.indexOf('varying vec3 vSeamAt;')).toBeLessThan(c.vert.indexOf('void main()'));
    const set = c.vert.indexOf('vSeamAt = '), made = c.vert.indexOf('vec3 transformed = vec3( position );');
    expect(made).toBeGreaterThan(0);                    // (three's own line: if it is renamed, this test must say so, not pass)
    expect(set).toBeGreaterThan(made);
    expect(c.vert.slice(set - 400, set)).toMatch(/instanceMatrix \*/);
    // …and the fragment stage adds the light to what the stone gives off, after three has set that up.
    for (const name of ['uSeamCore', 'uSeamBand', 'uSeamColor']) {
      expect(c.frag).toMatch(new RegExp(`uniform vec3 ${name};`));
      expect(c.uniforms[name]).toBeDefined();
    }
    const add = c.frag.indexOf('totalEmissiveRadiance += uSeamColor'), own = c.frag.indexOf('vec3 totalEmissiveRadiance = emissive;'), end = c.frag.indexOf('gl_FragColor = vec4( outgoingLight, diffuseColor.a );');
    expect(own).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(0);
    expect(add).toBeGreaterThan(own);
    expect(add).toBeLessThan(end);
  });
  it('seam() aims it; the scene can read where it is; and its strength is nothing until it is set', () => {
    const rocks = new Rocks('t', 1, true);
    const c = compiled(rocks);
    expect((c.uniforms.uSeamBand.value as Vector3).z).toBe(0);
    rocks.seam(new Vector3(4, 5, 6), 1.9, 2.0, 0xff8000, 0.8);
    expect((c.uniforms.uSeamCore.value as Vector3).toArray()).toEqual([4, 5, 6]);
    expect((c.uniforms.uSeamBand.value as Vector3).toArray()).toEqual([1.9, 2.0, 0.8]);
    const col = c.uniforms.uSeamColor.value as { r: number; g: number; b: number };
    expect(col.r).toBeGreaterThan(col.g);
    expect(col.g).toBeGreaterThan(col.b);
    const seen = rocks.mesh.userData.seam as { core: Vector3; band: Vector3 };
    expect(seen.core).toBe(c.uniforms.uSeamCore.value);
    expect(seen.band).toBe(c.uniforms.uSeamBand.value);
    // (Switched off with no width, it still has one: GLSL's smoothstep between two equal edges is undefined.)
    rocks.seam(new Vector3(), 0, 0, 0xff8000, 0);
    expect(seen.band.y).toBeGreaterThan(seen.band.x);
    expect(seen.band.z).toBe(0);
    rocks.seam(new Vector3(), 2, 1.5, 0xff8000, 1);
    expect(seen.band.y).toBeGreaterThan(seen.band.x);
  });
  it('the ember inside is a plain ball of its colour, drawn solid (it hides the bead and the beam behind it)', () => {
    const e = emberOf('gather-glow', 0xfff0d8);
    expect(e.name).toBe('gather-glow');
    expect(e.material.transparent).toBe(false);
    expect(e.material.depthWrite).toBe(true);
    expect(e.material.fog).toBe(false);
    e.geometry.computeBoundingSphere();
    expect(e.geometry.boundingSphere!.radius).toBeCloseTo(1, 5);
  });
});
