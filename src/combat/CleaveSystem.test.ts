import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Plane, Scene, Vector2, Vector3 } from 'three';
import { CleaveSystem, decode, encode } from './CleaveSystem';
import { Breakables } from '../world/Breakables';
import type { Footprint, GridFootprint } from '../world/Colliders';
import type { Enemy } from './Enemy';

function grid(): GridFootprint {
  const data = new Uint8Array(16 * 3);
  for (let c = 0; c < 16; c++) { data[c * 3] = 0; data[c * 3 + 1] = 255; data[c * 3 + 2] = 60; }
  return { kind: 'grid', id: 'test', x: 0, z: -20, rotY: 0, base: 0, minX: -2, minZ: -2, cell: 1, nx: 4, nz: 4, unit: 0.1, data, r: 3, top: 6 };
}

/** A 4 x 6 x 4 m house at (0, 0, -20), the hero at the origin, the camera behind him looking at it. */
function setup(enemies: Enemy[] = [], heroAt = { x: 0, y: 0, z: 0 }, locked = { on: true }) {
  const scene = new Scene();
  const added: Footprint[] = [];
  const heights = {
    add: (...f: Footprint[]) => { added.push(...f); },
    remove: (...f: Footprint[]) => { for (const x of f) { const i = added.indexOf(x); if (i >= 0) added.splice(i, 1); } },
    heightAt: () => 0,
  };
  const breakables = new Breakables(heights);
  const root = new Group();
  root.position.set(0, 0, -20);
  const mesh = new Mesh(new BoxGeometry(4, 6, 4, 4, 6, 4), new MeshStandardMaterial());
  mesh.position.y = 3;
  root.add(mesh);
  scene.add(root);
  const target = { id: 'house', object: root, footprints: [grid()] as Footprint[], size: 6 };
  heights.add(...target.footprints);
  breakables.register(target);
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 500);
  camera.position.set(0, 3, 6); camera.lookAt(0, 3, -20); camera.updateMatrixWorld();
  const hits: Array<{ e: Enemy; at: Vector3 }> = [];
  const sent: string[] = [];
  const cleave = new CleaveSystem({
    camera, scene, breakables, heights, enemies: () => enemies,
    input: { mouseDown: () => false, isDown: () => false, takeMouseDelta: () => ({ dx: 0, dy: 0 }), get locked() { return locked.on; } },
    hero: () => heroAt,
    hit: (e, at) => hits.push({ e, at }),
    send: (code) => sent.push(code),
  });
  return { scene, breakables, mesh, root, added, cleave, hits, sent, target };
}

const yRange = (m: Mesh) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox!; };

describe('CleaveSystem', () => {
  it('a level line across the house at mid-height cuts it: the lower part stays, the top falls, the collider comes down', () => {
    const s = setup();
    // The house's middle (y = 3) is at the screen's centre; a slightly slanted line across it.
    const r = s.cleave.cutAlong(new Vector2(-0.6, 0.05), new Vector2(0.6, -0.02));
    expect(r.buildings).toBe(1);
    // What is left of the mesh stays under the cut (local y: -3..3, the cut near 0).
    expect(yRange(s.mesh).max.y).toBeLessThan(0.6);
    expect(yRange(s.mesh).min.y).toBeCloseTo(-3, 3);
    // The collider was cut down to it.
    const g = s.added[0] as GridFootprint;
    expect(g).not.toBe(s.target.footprints[0]);
    expect(g.top).toBeLessThan(3.7);
    // The top is its own piece in the scene, and it falls to the ground.
    const piece = s.scene.children.find((o) => o.name === 'cleaved:house')!;
    expect(piece).toBeTruthy();
    const y0 = piece.position.y;
    for (let t = 0; t < 4; t += 0.05) s.cleave.frame(0.05);
    expect(piece.position.y).toBeLessThan(y0 - 1);
    // (It slid off the stump first: it lies clear of the house, not back on top of it.)
    expect(Math.hypot(piece.position.x, piece.position.z + 20)).toBeGreaterThan(1.5);
    // Lying there it is solid.
    expect(s.added.some((f) => f.kind === 'box' && f.rubble)).toBe(true);
    // The cut went out to the others.
    expect(s.sent.length).toBe(1);
  });

  it('a line that misses the house on screen cuts nothing', () => {
    const s = setup();
    const r = s.cleave.cutAlong(new Vector2(0.7, 0.8), new Vector2(0.95, 0.85));
    expect(r.buildings).toBe(0);
    expect(yRange(s.mesh).max.y).toBeCloseTo(3, 3);
  });

  it('a mob the line crosses takes the stroke where the cut meets its body', () => {
    const body = new Group();
    const e = { alive: true, pos: { x: 1, y: 0, z: -10 }, object: body } as unknown as Enemy;
    body.add(new Mesh(new BoxGeometry(1, 2, 1).translate(1, 1, -10)));
    const s = setup([e]);
    // Screen row of the mob's chest.
    const p = new Vector3(1, 1, -10).project(new PerspectiveCamera().copy((s.cleave as unknown as { d: { camera: PerspectiveCamera } }).d.camera));
    s.cleave.cutAlong(new Vector2(-0.9, p.y), new Vector2(0.9, p.y));
    expect(s.hits.length).toBe(1);
    expect(s.hits[0].at.y).toBeGreaterThan(0.5);
    expect(s.hits[0].at.y).toBeLessThan(1.5);
  });

  it('another player\'s cut cuts the same thing here', () => {
    const a = setup();
    a.cleave.cutAlong(new Vector2(-0.6, 0.05), new Vector2(0.6, -0.02));
    const b = setup();
    b.cleave.remote(a.sent[0]);
    expect(yRange(b.mesh).max.y).toBeCloseTo(yRange(a.mesh).max.y, 2);
  });

  it('a cut thing rebuilt after breaking is whole again', () => {
    const s = setup();
    const before = s.mesh.geometry;
    s.cleave.cutAlong(new Vector2(-0.6, 0.05), new Vector2(0.6, -0.02));
    s.cleave.rebuilt(s.breakables.entries[0]);
    expect(s.mesh.geometry).toBe(before);
  });
});

describe('CleaveSystem, the review of 2026-12-07', () => {
  it('a house cut twice is whole again after its rebuild (its own geometry, not the first cut)', () => {
    const s = setup();
    const before = s.mesh.geometry;
    s.cleave.cutAlong(new Vector2(-0.6, 0.05), new Vector2(0.6, -0.02));
    s.cleave.cutAlong(new Vector2(-0.6, -0.15), new Vector2(0.6, -0.12));
    s.cleave.rebuilt(s.breakables.entries[0]);
    expect(s.mesh.geometry).toBe(before);
  });

  it('a cut house cannot be lifted whole (its cut collider would be lost)', () => {
    const s = setup();
    s.cleave.cutAlong(new Vector2(-0.6, 0.05), new Vector2(0.6, -0.02));
    expect(s.breakables.takeWhole(0, -20)).toBeNull();
  });

  it('a level cut slides off away from the one who cast it on every screen', () => {
    const a = setup();
    a.cleave.cutAlong(new Vector2(-0.6, 0.0), new Vector2(0.6, 0.0));
    // The other player stands on the far side of the house.
    const b = setup([], { x: 0, y: 0, z: -40 });
    b.cleave.remote(a.sent[0]);
    for (let t = 0; t < 1; t += 0.05) { a.cleave.frame(0.05); b.cleave.frame(0.05); }
    const pa = a.scene.children.find((o) => o.name === 'cleaved:house')!.position;
    const pb = b.scene.children.find((o) => o.name === 'cleaved:house')!.position;
    expect(Math.sign(pb.z + 20)).toBe(Math.sign(pa.z + 20));
  });

  it('a falling piece waits while the game is paused (a menu)', () => {
    const lock = { on: true };
    const s = setup([], { x: 0, y: 0, z: 0 }, lock);
    s.cleave.cutAlong(new Vector2(-0.6, 0.05), new Vector2(0.6, -0.02));
    const piece = s.scene.children.find((o) => o.name === 'cleaved:house')!;
    const y0 = piece.position.y;
    lock.on = false;
    for (let t = 0; t < 1; t += 0.05) s.cleave.frame(0.05);
    expect(piece.position.y).toBe(y0);
  });

  it('a sunk piece is taken away and its meshes freed', () => {
    const s = setup();
    s.cleave.cutAlong(new Vector2(-0.6, 0.05), new Vector2(0.6, -0.02));
    const piece = s.scene.children.find((o) => o.name === 'cleaved:house')! as Group;
    const geo = (piece.children[0] as Mesh).geometry;
    let freed = false;
    geo.addEventListener('dispose', () => { freed = true; });
    for (let t = 0; t < 30; t += 0.1) s.cleave.frame(0.1);
    expect(piece.parent).toBeNull();
    expect(freed).toBe(true);
  });
});

describe('the cut message', () => {
  it('round-trips the plane, the side that comes off and the keys', () => {
    const plane = new Plane(new Vector3(0.1, 0.99, 0).normalize(), -3.25);
    const m = decode(encode(plane, new Vector3(0, 1, 0), ['10:20:house', '3:4:x']))!;
    expect(m.plane.normal.y).toBeCloseTo(plane.normal.y, 3);
    expect(m.plane.constant).toBeCloseTo(-3.25, 3);
    expect(m.keys).toEqual(['10:20:house', '3:4:x']);
    expect(decode('nonsense')).toBeNull();
  });
});
