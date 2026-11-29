import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { StoneWall, wallSource } from './StoneWall';

describe('StoneWall from the Meshy wall model', () => {
  it('stands on the ground even when the model is also placed in the world, moved and scaled (2026-11-16: it floated 1.4 m up)', () => {
    const world = new Group();
    world.position.set(50, 10, -4);
    world.scale.setScalar(3);
    const root = new Group();
    const m = new Mesh(new BoxGeometry(2.6, 1.2, 0.5, 8, 4, 2), new MeshStandardMaterial());
    m.position.y = 0.6;
    root.add(m);
    world.add(root);
    world.updateMatrixWorld(true);
    const src = wallSource(root)!;
    expect(src.height).toBeCloseTo(1.2, 1);
    expect(src.floor).toBeCloseTo(0, 1);
    const w = new StoneWall(src, new Vector3(0, 2, 0), 0, () => 2);
    for (let i = 0; i < 20; i++) w.update(0.1);
    let low = Infinity;
    for (const b of w.blocks) low = Math.min(low, b.proxy.position.y - b.half.y);
    expect(low).toBeGreaterThan(1.85);
    expect(low).toBeLessThan(2.15);
  });
  it('comes up out of the ground at the aim, not off the top of a post standing beside it', () => {
    const root = new Group();
    const m = new Mesh(new BoxGeometry(2.6, 1.2, 0.5, 8, 4, 2), new MeshStandardMaterial());
    m.position.y = 0.6;
    root.add(m);
    // A post's collider 1 m high at x = -1.5, the ground at 0 everywhere else.
    const w = new StoneWall(wallSource(root)!, new Vector3(0, 0, 0), Math.PI / 2, (x) => (Math.abs(x + 1.5) < 0.3 ? 1 : 0));
    for (let i = 0; i < 20; i++) w.update(0.1);
    // The half of the wall over the post (x < 0).
    let low = Infinity;
    for (const b of w.blocks) if (b.x < -0.2) low = Math.min(low, b.proxy.position.y - b.half.y);
    expect(low).toBeLessThan(0.3);
  });
});

describe('StoneWall as a shield and a missile (playtest 2026-11-18: "that solid wall should protect us ... then throw that wall into the snail")', () => {
  function src() {
    const root = new Group();
    const m = new Mesh(new BoxGeometry(2.6, 1.2, 0.5, 8, 4, 2), new MeshStandardMaterial());
    m.position.y = 0.6;
    root.add(m);
    return wallSource(root)!;
  }
  it('solid from the ground to over his head, end to end: no gap a ring or an orb slips through', () => {
    const cols: Array<{ x: number; z: number; r: number; top: number }> = [];
    new StoneWall(src(), new Vector3(0, 0, 0), 0, () => 0, (x, z, r, top) => { cols.push({ x, z, r, top }); return () => {}; });
    // Across +x the wall runs along z.
    for (let z = -2.6; z <= 2.6; z += 0.05) expect(cols.some((c) => Math.hypot(c.x, c.z - z) < c.r), `z ${z.toFixed(2)}`).toBe(true);
    for (const c of cols) expect(c.top).toBeGreaterThan(2.8);
  });
  it('hurled, it flies whole: every block keeps its place in the wall while it flies', () => {
    const w = new StoneWall(src(), new Vector3(0, 0, 0), 0, () => 0);
    for (let i = 0; i < 20; i++) w.update(0.1);
    const a = w.blocks[0].proxy.position, b = w.blocks[w.blocks.length - 1].proxy.position;
    const d0 = a.distanceTo(b);
    const y0 = a.y;
    w.hurl(new Vector3(20, 0, 0), () => 0);
    for (let i = 0; i < 6; i++) w.update(1 / 30);
    expect(w.flying).toBe(true);
    expect(a.y).toBeGreaterThan(y0 + 0.3);
    expect(a.distanceTo(b)).toBeCloseTo(d0, 4);
  });
  it('it comes down where it was thrown, and strikes the first thing in its way', () => {
    const open = new StoneWall(src(), new Vector3(0, 0, 0), 0, () => 0);
    for (let i = 0; i < 20; i++) open.update(0.1);
    open.hurl(new Vector3(20, 0, 0), () => 0);
    for (let i = 0; i < 120 && !open.struck; i++) open.update(1 / 60);
    expect(open.struck).not.toBeNull();
    expect(open.struck!.x).toBeGreaterThan(15);
    expect(open.struck!.x).toBeLessThan(24);
    const shell = (x: number) => (x > 11 ? 8 : 0);
    const blocked = new StoneWall(src(), new Vector3(0, 0, 0), 0, () => 0);
    for (let i = 0; i < 20; i++) blocked.update(0.1);
    blocked.hurl(new Vector3(20, 0, 0), shell);
    for (let i = 0; i < 120 && !blocked.struck; i++) blocked.update(1 / 60);
    expect(blocked.struck!.x).toBeLessThan(12.5);
  });
});

// The playtest of 2026-11-28: "show that the wall protected us from snail attacks". A shot that dies on the standing
// wall is known to have hit it (CombatSystem bursts stone and sparks there), and none is counted once it has gone.
describe('StoneWall.shields', () => {
  function src() {
    const root = new Group();
    const m = new Mesh(new BoxGeometry(2.6, 1.2, 0.5, 8, 4, 2), new MeshStandardMaterial());
    m.position.y = 0.6;
    root.add(m);
    return wallSource(root)!;
  }
  it('is true at its face, across its length, under its top; false beside it, over it, or once kicked away', () => {
    const w = new StoneWall(src(), new Vector3(0, 0, 0), 0, () => 0, () => () => {});
    // (Not while it is still rising out of the ground: review 2026-11-29.)
    expect(w.shields(0.7, 1.4, 0)).toBe(false);
    w.update(1);
    // Across +x: it runs along z, its faces at x ≈ ±thickness.
    expect(w.shields(0.7, 1.4, 0)).toBe(true);
    expect(w.shields(-0.7, 2.5, 2.0)).toBe(true);
    expect(w.shields(3, 1.4, 0)).toBe(false);
    expect(w.shields(0.5, 1.4, 5)).toBe(false);
    expect(w.shields(0.5, 9, 0)).toBe(false);
    w.up = false;
    expect(w.shields(0.7, 1.4, 0)).toBe(false);
  });
});
