import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { Breakables, breakHp, canBreak, collapseDelay, POWER, rebuildDue, standingReach, stopsHero, trimGrid, unheld, type BreakTarget } from './Breakables';
import { HeightWorld, type GridFootprint } from './Colliders';
import { blockCount, chunkCount } from './Fracture';

function grid(): GridFootprint {
  // 4 x 4 cells of 1 m, centred on (10, 10), all solid 6 m tall (unit 0.1 → top 60).
  const data = new Uint8Array(16 * 3);
  for (let c = 0; c < 16; c++) { data[c * 3] = 0; data[c * 3 + 1] = 255; data[c * 3 + 2] = 60; }
  return { kind: 'grid', id: 'test', x: 10, z: 10, rotY: 0, base: 0, minX: -2, minZ: -2, cell: 1, nx: 4, nz: 4, unit: 0.1, data, r: 3, top: 6 };
}

describe('hit points and power', () => {
  it('props break in one light blow; a house takes about six heavies or two spells; a cathedral needs bursts', () => {
    expect(breakHp(1)).toBeLessThanOrEqual(POWER.light);
    expect(breakHp(8) / POWER.heavy).toBeGreaterThanOrEqual(5);
    expect(breakHp(8) / POWER.heavy).toBeLessThanOrEqual(7);
    expect(Math.ceil(breakHp(8) / POWER.spell)).toBe(2);
    expect(breakHp(50) / POWER.burst).toBeGreaterThanOrEqual(3);
  });

  it('light combo hits only break props', () => {
    expect(canBreak(1, 'light')).toBe(true);
    expect(canBreak(8, 'light')).toBe(false);
    expect(canBreak(8, 'heavy')).toBe(true);
  });
});

describe('unheld', () => {
  it('a chunk joined to the ground through standing neighbours stands; a tower blown through the middle drops its top', () => {
    // 0-1-2-3-4 stacked, 0 on the ground.
    const adj = [[1], [0, 2], [1, 3], [2, 4], [3]];
    const ground = [true, false, false, false, false];
    expect(unheld(adj, [true, true, false, true, true], ground).sort()).toEqual([3, 4]);
    expect(unheld(adj, [true, true, true, true, true], ground)).toEqual([]);
  });

  it('a wall held up from the side still stands', () => {
    // 0 1 on the ground, 3 over 0, 2 over 1; 0 gone, 3 hangs on 2.
    const adj = [[1, 3], [0, 2], [1, 3], [0, 2]];
    expect(unheld(adj, [false, true, true, true], [true, true, false, false])).toEqual([]);
  });

  it('with positions: a chunk stacked on an overhanging chunk keeps that overhang', () => {
    // 0 a post; 1 beside it 1.5 m out (overhang 1.5); 2 on top of 1; 3 beside 2 another 0.5 m out (2.0: falls).
    const pos = [{ x: 0, y: 1, z: 0 }, { x: 1.5, y: 1, z: 0 }, { x: 1.5, y: 2, z: 0 }, { x: 2, y: 2, z: 0 }];
    expect(unheld([[1], [0, 2], [1, 3], [2]], [true, true, true, true], [true, false, false, false], pos)).toEqual([3]);
  });

  // Playtest 2026-11-18: roofs hung 4 m out over walls that were gone, held only by the roof beside them.
  it('with positions: a row of roof chunks held up only from the side falls past a short overhang', () => {
    // 0 a wall chunk on the ground at x 0; 1..5 a roof row at y 3 running out along x, 1 m apart, 1 resting on 0.
    const pos = [{ x: 0, y: 1, z: 0 }, ...[0, 1, 2, 3, 4].map((i) => ({ x: i, y: 3, z: 0 }))];
    const adj = [[1], [0, 2], [1, 3], [2, 4], [3, 5], [4]];
    const out = unheld(adj, pos.map(() => true), [true, false, false, false, false, false], pos);
    // 1 sits on the wall; 2 overhangs 1 m (held); 3+ overhang 2 m or more (fall).
    expect(out.sort()).toEqual([3, 4, 5]);
  });

  it('with positions: a stack held from below stands however tall; a lintel spans a short gap', () => {
    const tower = [0, 1, 2, 3, 4, 5].map((i) => ({ x: 0, y: i, z: 0 }));
    const adjT = tower.map((_, i) => [i - 1, i + 1].filter((j) => j >= 0 && j < tower.length));
    expect(unheld(adjT, tower.map(() => true), tower.map((_, i) => i === 0), tower)).toEqual([]);
    // Two posts 2 m apart (0 and 1, grounded) under a beam of two chunks (2 over post 0, 3 over post 1).
    const pos = [{ x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, { x: 0.5, y: 1.2, z: 0 }, { x: 1.5, y: 1.2, z: 0 }];
    expect(unheld([[2], [3], [0, 3], [1, 2]], [true, true, true, true], [true, true, false, false], pos)).toEqual([]);
  });

  it('with positions: a chunk hanging below its only neighbour (nothing under it) falls', () => {
    const pos = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 2.5, y: 1, z: 0 }, { x: 2.5, y: 0, z: 0 }];
    // 0-1 a post; 2 beside 1 at 2.5 m (too far out), 3 hangs under 2.
    expect(unheld([[1], [0, 2], [1, 3], [2]], [true, true, true, true], [true, false, false, false], pos).sort()).toEqual([2, 3]);
  });
});

describe('collapseDelay', () => {
  it('the walls by the blow go first, the far side last, within a second and a half for a big hall', () => {
    expect(collapseDelay(0, 6, 0.5)).toBeLessThan(collapseDelay(6, 6, 0.5));
    expect(collapseDelay(12, 50, 0.5)).toBeLessThanOrEqual(1.6);
    expect(collapseDelay(0, 6, 0.5)).toBeGreaterThanOrEqual(0);
  });
});

describe('trimGrid', () => {
  it('clears cells with nothing standing over them and lowers the rest to what stands, leaving the shared grid alone', () => {
    const f = grid();
    const before = f.data.slice();
    // One chunk left, over the cell at local (-1.5, -1.5), its top 2 m up.
    const t = trimGrid(f, [{ x: -1.5, y: 1.5, z: -1.5, r: 0.5 }]);
    expect(f.data).toEqual(before);
    const cell = (i: number, k: number) => t.data[(k * 4 + i) * 3 + 2];
    expect(cell(0, 0)).toBe(20);
    expect(cell(3, 3)).toBe(0);
  });
});

describe('rebuildDue', () => {
  it('waits its time, then rebuilds only out of the hero\'s sight and at least REBUILD_AWAY off', () => {
    expect(rebuildDue({ brokeAt: 0, quick: true }, 30, 200, false)).toBe(false);
    expect(rebuildDue({ brokeAt: 0, quick: true }, 61, 200, false)).toBe(true);
    expect(rebuildDue({ brokeAt: 0, quick: true }, 61, 20, false)).toBe(false);
    expect(rebuildDue({ brokeAt: 0, quick: true }, 61, 70, true)).toBe(false);
    expect(rebuildDue({ brokeAt: 0, quick: false }, 120, 200, false)).toBe(false);
    expect(rebuildDue({ brokeAt: 0, quick: false }, 181, 200, false)).toBe(true);
  });
});

function house(): { target: BreakTarget; root: Group } {
  const root = new Group();
  root.position.set(10, 0, 10);
  const mesh = new Mesh(new BoxGeometry(4, 6, 4, 6, 8, 6), new MeshStandardMaterial());
  mesh.position.y = 3;
  root.add(mesh);
  const parent = new Group();
  parent.add(root);
  return { root, target: { id: 'house', object: root, footprints: [grid()], size: 6 } };
}

function world() {
  const added: unknown[] = [];
  const heights = {
    added,
    add: (...f: unknown[]) => { added.push(...f); },
    remove: (...f: unknown[]) => { for (const x of f) { const i = added.indexOf(x); if (i >= 0) added.splice(i, 1); } },
    heightAt: () => 0,
  };
  return heights;
}

describe('Breakables', () => {
  it('a blow on a house knocks out the chunks near it and trims its collider', () => {
    const h = world();
    const b = new Breakables(h);
    const { target, root } = house();
    h.add(...target.footprints);
    b.register(target);
    b.damageAt(10, 1, 12, 1.5, 'spell');
    const e = b.entries[0];
    expect(e.state).toBe('broken');
    expect(root.visible).toBe(false);
    expect(b.sim.pieces.length).toBeGreaterThan(0);
    expect(h.added).not.toContain(target.footprints[0]);
    expect(h.added.length).toBe(1);
  });

  it('comes down when a blow takes nearly all of it: the collider goes at once, the rest falls one after another', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    h.add(...target.footprints);
    b.register(target);
    const before = b.sim.pieces.length;
    // (v13: hit points no longer bring a building down; a blow reaching 92 % of its blocks leaves too little standing.)
    b.damageAt(10, 2.4, 10, 3.2, 'burst');
    expect(b.entries[0].state).toBe('rubble');
    expect(h.added.length).toBe(0);
    // (What the blow left with nothing under it falls at once; anything still standing gives way in the wave.)
    for (let t = 0; t < 2; t += 0.05) b.update(0.05, { x: 0, z: 0 });
    expect(b.entries[0].chunks.every((c) => !c.standing)).toBe(true);
    void before;
  });

  it('a chunk that loses what held it up drops: it is not thrown away from the blow', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    h.add(...target.footprints);
    b.register(target);
    // Knock out the bottom of one side; what stood on it falls.
    b.damageAt(10, 0.5, 12, 2.2, 'skill');
    const e = b.entries[0];
    const dropped = e.chunks.filter((c) => !c.standing && c.piece && c.fell);
    for (const c of dropped) expect(Math.hypot(c.piece!.vx, c.piece!.vz)).toBeLessThan(1.2);
  });

  it('rubble at rest is solid: a box collider on each big piece, as high as the piece', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    h.add(...target.footprints);
    b.register(target);
    // (v13: buildings only lose what a blow reaches; one that reaches it all brings it down.)
    for (let i = 0; i < 3; i++) b.damageAt(10, 3, 10, 6, 'burst');
    for (let t = 0; t < 12; t += 0.05) b.update(0.05, { x: 0, z: 0 });
    const boxes = h.added.filter((f) => (f as { kind: string }).kind === 'box') as Array<{ top: number; x: number; z: number }>;
    expect(boxes.length).toBeGreaterThan(0);
    for (const f of boxes) {
      const p = b.sim.pieces.find((q) => Math.abs(q.x - f.x) < 1e-6 && Math.abs(q.z - f.z) < 1e-6)!;
      expect(p).toBeTruthy();
      expect(f.top).toBeGreaterThan(p.y - 0.01);
      expect(f.top).toBeLessThan(p.y + p.r + 0.01);
    }
  });

  it('a piece that goes (faded, crushed, swallowed) takes its rubble collider with it: nothing rests on air (round 4)', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    h.add(...target.footprints);
    b.register(target);
    for (let i = 0; i < 3; i++) b.damageAt(10, 3, 10, 6, 'burst');
    for (let t = 0; t < 12; t += 0.05) b.update(0.05, { x: 0, z: 0 });
    const boxes = () => h.added.filter((f) => (f as { kind: string }).kind === 'box');
    const n = boxes().length;
    expect(n).toBeGreaterThan(0);
    const f = boxes()[0] as { x: number; z: number };
    const p = b.sim.pieces.find((q) => Math.abs(q.x - f.x) < 1e-6 && Math.abs(q.z - f.z) < 1e-6)!;
    b.sim.remove(p);
    b.update(0.05, { x: 0, z: 0 });
    expect(boxes().length).toBe(n - 1);
    expect(boxes()).not.toContain(f);
  });

  it('rubble colliders are marked rubble, and the pieces ask for their ground without them (round 4: blocks on air)', () => {
    const asked: unknown[] = [];
    const h = { ...world(), heightAt: (...a: unknown[]) => { asked.push(a[5]); return 0; } };
    h.added = (h as unknown as { added: unknown[] }).added;
    const b = new Breakables(h);
    const { target } = house();
    b.register(target);
    for (let i = 0; i < 3; i++) b.damageAt(10, 3, 10, 6, 'burst');
    for (let t = 0; t < 12; t += 0.05) b.update(0.05, { x: 0, z: 0 });
    const boxes = h.added.filter((f) => (f as { kind: string }).kind === 'box') as Array<{ rubble?: boolean }>;
    expect(boxes.length).toBeGreaterThan(0);
    for (const f of boxes) expect(f.rubble).toBe(true);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((x) => x === true)).toBe(true);
  });

  it('a light blow on a house does nothing', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    b.register(target);
    b.damageAt(10, 1, 12, 1.5, 'light');
    expect(b.entries[0].state).toBe('intact');
  });

  it('rebuilds after its time when the hero is away: the model and collider come back, the rubble goes', () => {
    const h = world();
    const b = new Breakables(h);
    const { target, root } = house();
    h.add(...target.footprints);
    b.register(target);
    // (v13: buildings only lose what a blow reaches; one that reaches it all brings it down.)
    for (let i = 0; i < 3; i++) b.damageAt(10, 3, 10, 6, 'burst');
    for (let t = 0; t < 200; t += 0.5) b.update(0.5, { x: 300, z: 300 }, () => false);
    expect(b.entries[0].state).toBe('intact');
    expect(root.visible).toBe(true);
    expect(h.added).toContain(target.footprints[0]);
    expect(b.sim.pieces.length).toBe(0);
  });

  it('calls back when a building that houses someone comes down', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    let fell = 0;
    b.onCollapse = () => { fell++; };
    b.register({ ...target, quick: true });
    // (v13: buildings only lose what a blow reaches; one that reaches it all brings it down.)
    for (let i = 0; i < 3; i++) b.damageAt(10, 3, 10, 6, 'burst');
    expect(fell).toBe(1);
  });

  it('blows that waited for the cut collapse a building once, not once per blow (review 2026-11-16)', async () => {
    const { SyncFracturer } = await import('./FractureObject');
    const h = world();
    const b = new Breakables(h);
    const sync = new SyncFracturer();
    let ready = false;
    b.fracturer = { get: (...a) => (ready ? sync.get(...a) : null) };
    const { target } = house();
    let fell = 0;
    b.onCollapse = () => { fell++; };
    b.register({ ...target, quick: true });
    for (let i = 0; i < 4; i++) b.damageAt(10, 3, 10, 6, 'burst');
    expect(fell).toBe(0);
    ready = true;
    b.update(0.016, { x: 0, z: 0 });
    expect(fell).toBe(1);
  });
});

describe('blocks (v12: a house comes apart block by block, the reel\'s look)', () => {
  it('a stone house breaks into about blockCount(size) brick-sized blocks, drawn in a few batches', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    b.register(target);
    b.damageAt(10, 1, 12, 1.5, 'spell');
    const e = b.entries[0];
    expect(e.chunks.length).toBeGreaterThan(blockCount(6) * 0.6);
    expect(e.chunks.length).toBeLessThan(blockCount(6) * 1.6);
    expect(e.group!.children.filter((c) => (c as { isBatchedMesh?: boolean }).isBatchedMesh).length).toBe(2);
  });
  it('Low quality cuts fewer, bigger blocks', () => {
    const h = world();
    const b = new Breakables(h);
    b.blockScale = 0.4;
    const { target } = house();
    b.register(target);
    b.damageAt(10, 1, 12, 1.5, 'spell');
    expect(b.entries[0].chunks.length).toBeLessThan(blockCount(6) * 0.7);
  });
  it('a tree keeps its Voronoi logs', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    b.register({ ...target, id: 'tree', tree: true });
    b.damageAt(10, 1, 12, 1.5, 'spell');
    expect(b.entries[0].chunks.length).toBeLessThanOrEqual(chunkCount(6) + 2);
  });
});

describe('tear (v12: a vortex lifts a building away block by block, the reel\'s black hole)', () => {
  it('pulls loose a few standing blocks a call, the top ones first, without throwing them', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    h.add(...target.footprints);
    b.register(target);
    const n = b.tear(10, 10, 8, 5);
    expect(n).toBe(5);
    const e = b.entries[0];
    expect(e.state).toBe('broken');
    const gone = e.chunks.filter((c) => !c.standing);
    expect(gone).toHaveLength(5);
    const top = Math.max(...e.chunks.map((c) => c.y));
    for (const c of gone) expect(c.y).toBeGreaterThan(top - 1);
    for (const c of gone) expect(Math.hypot(c.piece!.vx, c.piece!.vz)).toBeLessThan(1.5);
  });
  it('out of reach: nothing; torn to the last third: it comes down', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    b.register(target);
    expect(b.tear(40, 40, 5, 5)).toBe(0);
    for (let i = 0; i < 200 && b.entries[0].state !== 'rubble'; i++) b.tear(10, 10, 8, 6);
    expect(b.entries[0].state).toBe('rubble');
  });
});

describe('rebuild and the zone (review 2026-11-16)', () => {
  it('a thing rebuilt while its place is not shown (the hero in a realm) stays hidden, and is no longer marked broken', () => {
    const h = world();
    const b = new Breakables(h);
    b.shownNow = () => false;
    const { target } = house();
    b.register({ ...target, quick: true });
    // (v13: buildings only lose what a blow reaches; one that reaches it all brings it down.)
    for (let i = 0; i < 3; i++) b.damageAt(10, 3, 10, 6, 'burst');
    expect(target.object.visible).toBe(false);
    for (let t = 0; t < 400; t += 1) b.update(1, { x: 500, z: 500 }, () => false);
    expect(b.entries[0].state).toBe('intact');
    expect(target.object.visible).toBe(false);
    expect(target.object.userData.hidden).toBeUndefined();
  });
});

describe('Breakables providers (instanced flora)', () => {
  it('registers a thing only when a blow reaches it, breaks it once, hides then shows it again', () => {
    const h = world();
    const b = new Breakables(h);
    const parent = new Group();
    let hidden = 0, shown = 0, asked = 0;
    const tree = (): BreakTarget => {
      const root = new Group();
      root.position.set(5, 0, 0);
      root.add(new Mesh(new BoxGeometry(0.6, 6, 0.6, 2, 8, 2), new MeshStandardMaterial()));
      return { id: 'pine', key: 'pine#3', object: root, parent, footprints: [], size: 2, hide: () => { hidden++; }, show: () => { shown++; } };
    };
    b.providers.push((x, z, r) => { asked++; return Math.hypot(x - 5, z) <= r + 1 ? [tree()] : []; });
    expect(b.entries.length).toBe(0);
    b.damageAt(5, 1, 0.5, 1, 'heavy');
    b.damageAt(5, 1, 0.5, 1, 'heavy');
    expect(asked).toBe(2);
    expect(b.entries.length).toBe(1);
    expect(b.entries[0].state).toBe('rubble');
    expect(hidden).toBe(1);
    for (let t = 0; t < 200; t += 0.5) b.update(0.5, { x: 300, z: 300 }, () => false);
    expect(shown).toBe(1);
  });

  it('a brief thing (a tree, a flower) leaves no solid rubble and its pieces are gone within ten seconds', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    b.register({ ...target, footprints: [], brief: true });
    b.damageAt(10, 1, 12, 3, 'burst');
    b.damageAt(10, 1, 12, 3, 'burst');
    expect(b.entries[0].state).toBe('rubble');
    for (let t = 0; t < 12; t += 0.1) {
      b.update(0.1, { x: 0, z: 0 });
      expect(h.added.length).toBe(0);
    }
    expect(b.sim.pieces.length).toBe(0);
  });

  it('a brief thing\'s pieces shrink away as they fly: leaves are gone two seconds after the blow', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    b.register({ ...target, footprints: [], brief: true });
    b.damageAt(10, 1, 12, 3, 'burst');
    b.damageAt(10, 1, 12, 3, 'burst');
    for (let t = 0; t < 2; t += 0.1) b.update(0.1, { x: 0, z: 0 });
    expect(b.sim.pieces.length).toBe(0);
  });
});

describe('Breakables: what things are made of', () => {
  it('a tree drops solid logs from its trunk; only its crown flutters away', () => {
    const h = world();
    const b = new Breakables(h);
    const parent = new Group();
    const root = new Group();
    root.position.set(5, 0, 0);
    const trunk = new Mesh(new BoxGeometry(0.6, 6, 0.6, 2, 12, 2), new MeshStandardMaterial());
    trunk.position.y = 3;
    root.add(trunk);
    parent.add(root);
    b.register({ id: 'pine', object: root, footprints: [], size: 6, tree: true, material: 'wood' });
    for (let i = 0; i < 3; i++) b.damageAt(5, 1, 0, 3, 'burst');
    for (let t = 0; t < 12; t += 0.05) b.update(0.05, { x: 0, z: 0 });
    // Logs stay; the crown's bits are gone.
    expect(b.sim.pieces.length).toBeGreaterThan(0);
    for (const p of b.sim.pieces) expect(p.y).toBeLessThan(3);
  });

  it('a boulder is stone: its pieces stay as rubble (they do not shrink away like leaves)', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    b.register({ ...target, footprints: [], material: 'stone' });
    for (let i = 0; i < 3; i++) b.damageAt(10, 1, 12, 3, 'burst');
    for (let t = 0; t < 12; t += 0.1) b.update(0.1, { x: 0, z: 0 });
    expect(b.sim.pieces.length).toBeGreaterThan(5);
  });
});

describe('local breaking (playtest 2026-11-17: "only the part that was hit breaks")', () => {
  it('blow after blow on one corner knocks out blocks there; the house still stands', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    h.add(...target.footprints);
    b.register(target);
    for (let i = 0; i < 8; i++) b.damageAt(11.8, 4.5, 11.8, 1, 'heavy');
    const e = b.entries[0];
    expect(e.state).toBe('broken');
    const standing = e.chunks.filter((c) => c.standing).length;
    expect(standing).toBeGreaterThan(e.chunks.length * 0.6);
  });
  it('a blow that takes out nearly everything brings the rest down', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    h.add(...target.footprints);
    b.register(target);
    b.damageAt(10, 3, 10, 6, 'burst');
    expect(b.entries[0].state).toBe('rubble');
  });
});

describe('a punch (a thrown mob flying through, playtest 2026-11-18: "a hole roughly similar size to the mob")', () => {
  /** A big stone head: a 20 m block in coarse chunks (the crowned head's are ~3 m). */
  function head(): BreakTarget {
    const root = new Group();
    root.position.set(0, 0, 0);
    const mesh = new Mesh(new BoxGeometry(20, 20, 20, 6, 6, 6), new MeshStandardMaterial());
    mesh.position.y = 10;
    root.add(mesh);
    new Group().add(root);
    return { id: 'crowned-head', object: root, footprints: [], size: 28 };
  }
  it('blow after blow along its flight line, it bores a tunnel through: what is off the line stays, the head stands', () => {
    const h = world();
    const b = new Breakables(h);
    b.register(head());
    for (let x = -11; x <= 11; x += 0.8) b.damageAt(x, 6, 0, 1.2, 'punch');
    const e = b.entries[0];
    expect(e.state).not.toBe('rubble');
    const gone = e.chunks.filter((c) => !c.standing);
    expect(gone.length).toBeGreaterThan(0);
    expect(gone.length).toBeLessThan(e.chunks.length * 0.3);
    // Solid stone that big holds over a tunnel: nothing falls from above it.
    expect(gone.filter((c) => c.fell).length).toBe(0);
    // Nothing more than a chunk's width off the line was knocked out by the blows themselves.
    for (const c of gone) if (!c.fell) expect(Math.hypot(c.y - 6, c.z), `chunk at ${c.x.toFixed(1)},${c.y.toFixed(1)},${c.z.toFixed(1)}`).toBeLessThan(1.2 + c.r + 0.5);
  });
});

describe('impact (playtest 2026-11-18, second round: "the thing that breaks is the thing that got hit on impact")', () => {
  function head(): BreakTarget {
    const root = new Group();
    const mesh = new Mesh(new BoxGeometry(20, 20, 20, 6, 6, 6), new MeshStandardMaterial());
    mesh.position.y = 10;
    root.add(mesh);
    new Group().add(root);
    return { id: 'crowned-head', object: root, footprints: [], size: 21, solid: true };
  }
  it('a body thrown into a monolith (the crowned head) knocks a crater just where it struck: carved stone, which a thrown mob may bore on into', () => {
    const b = new Breakables(world());
    b.register(head());
    expect(b.impact(-10, 6, 0, 1.1)).toBe('bore');
    const e = b.entries[0];
    expect(e.state).not.toBe('rubble');
    const gone = e.chunks.filter((c) => !c.standing);
    expect(gone.length).toBeGreaterThan(0);
    expect(gone.filter((c) => c.fell).length).toBe(0);
    for (const c of gone) expect(Math.hypot(c.x + 10, c.y - 6, c.z), `chunk at ${c.x.toFixed(1)},${c.y.toFixed(1)},${c.z.toFixed(1)}`).toBeLessThan(1.1 + Math.min(c.r, 0.8) + 0.4);
  });
  it('a monolith that size is cut finer than other buildings (a crater the size of a body, not a slab)', () => {
    const b = new Breakables(world());
    b.blockScale = 0.4;
    b.register(head());
    b.impact(-10, 6, 0, 1.1);
    expect(b.entries[0].chunks.length).toBeGreaterThanOrEqual(blockCount(21, 1));
  });
  it('anything smaller lets it through (a house): it loses only what the body passes', () => {
    const b = new Breakables(world());
    const { target } = house();
    b.register(target);
    expect(b.impact(10, 1.5, 10, 1)).toBe('through');
    expect(b.impact(500, 1.5, 500, 1)).toBe('none');
  });
  // (The playtest of 2026-12-26, the third: "we throw the mob into the middle of the house, but for some reason the
  // top of the house breaks". The blocks a body knocked out were thrown away from the point it struck, so every block
  // over that point went straight up, over the roof.)
  it('what a body knocks out of a house goes the way the body goes: along its flight, not up over the roof', () => {
    const b = new Breakables(world());
    const { target } = house();
    b.register(target);
    // Into its west wall at chest height, flying east.
    expect(b.impact(8.2, 1.5, 10, 1, 1, 0)).toBe('through');
    const flung = b.sim.pieces.filter((q) => Math.hypot(q.vx, q.vy, q.vz) > 1.5);
    expect(flung.length).toBeGreaterThan(0);
    for (const q of flung) {
      expect(q.vx, `a block at ${q.x.toFixed(1)},${q.y.toFixed(1)} goes on with him`).toBeGreaterThan(0);
      expect(q.vy, `and not up: ${q.vx.toFixed(1)}, ${q.vy.toFixed(1)}`).toBeLessThan(q.vx);
    }
  });
  // (The same complaint, seen again in the trailer's take after that: the roof still went up. A body is in a house
  // for twenty frames and strikes on each; every strike blasted the loose pieces round it, a lift with each blast, so
  // what its first blow knocked out was sent over the roof by the next nineteen, and higher the faster the game ran.)
  it('a body crossing a house carries the loose pieces on with it: none is thrown up, however many frames it is inside for', () => {
    const cross = (frames: number) => {
      const b = new Breakables(world());
      b.register(house().target);
      let up = 0, on = 0, high = 0;
      const look = () => { for (const q of b.sim.pieces) { up = Math.max(up, q.vy); on = Math.max(on, q.vx); high = Math.max(high, q.y); } };
      // In at its west wall at chest height and out of its east, flying east: a strike on every frame of the way.
      for (let i = 0; i <= frames; i++) {
        b.impact(8.2 + (4 * i) / frames, 1.5, 10, 1, 1, 0);
        look();
        b.update(0.33 / frames, { x: 10, z: 10 });
        look();
      }
      for (let i = 0; i < 60; i++) { b.update(1 / 60, { x: 10, z: 10 }); look(); }
      return { up, on, high };
    };
    const a = cross(20), c = cross(40);
    expect(a.on).toBeGreaterThan(1.5);
    for (const r of [a, c]) {
      expect(r.up, 'nothing goes up fast').toBeLessThan(4);
      expect(r.high, 'nothing is seen over the roof').toBeLessThan(6.5);
    }
    expect(c.on, 'and no faster for more frames').toBeLessThan(a.on * 1.25 + 0.5);
  });
  // The review of 2026-12-27: a blow that went through with no heading given (a friend's, sent without one) blasted
  // the loose pieces 1.5 m wider than before, with nothing behind it to push them from.
  it('a blow through with no heading blasts where it struck, no wider than it did; one with a heading does not blast', () => {
    const blasts: number[][] = [];
    const run = (dx: number, dz: number) => {
      const b = new Breakables(world());
      b.register(house().target);
      const blast0 = b.sim.blast.bind(b.sim);
      b.sim.blast = (...a: Parameters<typeof blast0>) => { blasts.push(a.slice(0, 4) as number[]); return blast0(...a); };
      expect(b.impact(8.2, 1.5, 10, 1, dx, dz)).toBe('through');
    };
    run(0, 0);
    expect(blasts.at(-1)).toEqual([8.2, 1.5, 10, 2]);
    // (One with a heading does not blast at all: it carries the loose pieces on, DebrisSim.sweep.)
    const n = blasts.length;
    run(1, 0);
    expect(blasts.length).toBe(n);
  });
  it('hit again after the crater (a spell, the body bursting): still only what is hit breaks, the head never comes down (playtest 2026-11-18, third round: "it shouldn\'t collapse the entire head")', () => {
    const b = new Breakables(world());
    b.register(head());
    b.impact(-10, 1.5, 0, 1.1);
    for (let i = 0; i < 6; i++) b.damageAt(-9.5, 1.5 + i * 0.3, 0, 1.6, 'skill');
    b.damageAt(-9.5, 2, 0, 3, 'heavy');
    const e = b.entries[0];
    expect(e.state).not.toBe('rubble');
    for (let i = 0; i < 300; i++) b.update(1 / 60, { x: -30, z: 0 });
    const gone = e.chunks.filter((c) => !c.standing);
    for (const c of gone) expect(Math.hypot(c.x + 9.5, c.y - 2, c.z), `chunk at ${c.x.toFixed(1)},${c.y.toFixed(1)},${c.z.toFixed(1)}`).toBeLessThan(3 + Math.min(c.r, 1) + 0.5);
    expect(e.chunks.filter((c) => c.standing).length).toBeGreaterThan(e.chunks.length * 0.8);
  });
  it('a big building that is not solid stone (a castle) still drops what a hole leaves unheld', () => {
    const b = new Breakables(world());
    const t = head();
    b.register({ ...t, id: 'castle', solid: undefined });
    b.impact(-10, 1.5, 0, 1.1);
    for (let i = 0; i < 40; i++) b.damageAt(-10 + (i % 20), 0.5 + Math.floor(i / 20) * 3.3, -10 + (i % 7) * 3, 3, 'heavy');
    expect(b.entries[0].chunks.some((c) => c.fell)).toBe(true);
  });
  it('struck along a flight before it is cut, the blows wait as one: no tunnel of queued holes landing all at once', async () => {
    const { SyncFracturer } = await import('./FractureObject');
    const b = new Breakables(world());
    const sync = new SyncFracturer();
    let ready = false;
    b.fracturer = { get: (...a) => (ready ? sync.get(...a) : null) };
    b.register(head());
    // (Not cut yet, it stops the body ('stop'): nothing is to fly on through stone that still stands whole.)
    for (let x = -10; x <= -4; x += 0.4) expect(b.impact(x, 6, 0, 1.1)).toBe('stop');
    ready = true;
    b.update(0.016, { x: -30, z: 0 });
    const gone = b.entries[0].chunks.filter((c) => !c.standing && !c.fell);
    expect(gone.length).toBeGreaterThan(0);
    for (const c of gone) expect(c.x).toBeLessThan(-10 + 1.1 + Math.min(c.r, 0.8) + 0.4);
    // Cut, it is stone to bore into.
    expect(b.impact(-9, 6, 0, 1.1, 1, 0)).toBe('bore');
  });
  // The review of 2026-12-27: every breakable 15 m across said 'stop', and a thrown mob now bores through whatever
  // says that: it flew level through a keep or a cathedral from wall to wall.
  it('only carved stone is bored: a big building that is not one stone (a keep, a cathedral) stops a thrown body at its wall, as it did', () => {
    const b = new Breakables(world());
    b.register({ ...head(), id: 'castle', solid: undefined });
    expect(b.impact(-10, 6, 0, 1.1, 1, 0)).toBe('stop');
    expect(b.entries[0].chunks.some((c) => !c.standing)).toBe(true);
  });
  it('the hero thrown at the head stops there, as at any wall that size: only a thrown mob bores in', () => {
    expect(stopsHero('bore')).toBe(true);
    expect(stopsHero('stop')).toBe(true);
    expect(stopsHero('through')).toBe(false);
    expect(stopsHero('none')).toBe(false);
  });
  // (The same review: a body boring through strikes on every frame of its way, some ninety of them, and each strike
  // blasted the loose rubble round it, a lift with each blast: the pieces left over the crown, and higher the faster
  // the game ran. DebrisSim.sweep was written to end just that in a house.)
  it('a body boring through the head lifts no rubble with every frame of its way: none goes higher however many frames it is in the stone for', () => {
    const bore = (frames: number) => {
      const b = new Breakables(world());
      b.register(head());
      let up = 0, high = 0, back = 0;
      const look = () => { for (const q of b.sim.pieces) { up = Math.max(up, q.vy); high = Math.max(high, q.y); back = Math.min(back, q.vx); } };
      // In at its west face 6 m up and on east through it, 20 m of stone in 2.4 s: a strike on every frame of the way.
      for (let i = 0; i < frames; i++) {
        expect(b.impact(-10 + (20 * i) / frames, 6, 0, 1.1, 1, 0)).toBe('bore');
        look();
        b.update(2.4 / frames, { x: -30, z: 0 });
        look();
      }
      return { up, high, back };
    };
    const a = bore(144), c = bore(288);
    // Its rubble comes back out of the hole, at whoever threw the body.
    expect(a.back).toBeLessThan(-1.5);
    for (const r of [a, c]) {
      expect(r.up, 'nothing goes up fast').toBeLessThan(6);
      expect(r.high, 'nothing is thrown over the crown').toBeLessThan(12);
    }
    expect(c.up, 'and no faster for more frames').toBeLessThan(a.up * 1.25 + 0.5);
  });
  it('a blow into the head with no heading (a friend\'s, sent without one) blasts where it struck, as it did', () => {
    const b = new Breakables(world());
    b.register(head());
    const blasts: number[][] = [];
    const blast0 = b.sim.blast.bind(b.sim);
    b.sim.blast = (...a: Parameters<typeof blast0>) => { blasts.push(a.slice(0, 4) as number[]); return blast0(...a); };
    expect(b.impact(-10, 6, 0, 1.1)).toBe('bore');
    expect(blasts).toEqual([[-10, 6, 0, 2.1]]);
    b.impact(-9.8, 6, 0, 1.1, 1, 0);
    expect(blasts.length).toBe(1);
  });
});

describe('rubbleFootprint (walkable rubble, nothing floating on a too-big box)', () => {
  it('a level block: its top is the block\'s top', async () => {
    const { rubbleFootprint } = await import('./Breakables');
    const f = rubbleFootprint({ x: 0, y: 0.2, z: 0, r: 0.5, qx: 0, qy: 0, qz: 0, qw: 1, hx: 0.4, hy: 0.2, hz: 0.3 } as never);
    expect(f.top).toBeGreaterThan(0.37);
    expect(f.top).toBeLessThanOrEqual(0.4);
  });
  it('a plank leaning at 45°: the box over it is no higher than the plank at its middle', async () => {
    const { rubbleFootprint } = await import('./Breakables');
    const s = Math.sin(Math.PI / 8), c = Math.cos(Math.PI / 8);
    const f = rubbleFootprint({ x: 0, y: 0.5, z: 0, r: 0.6, qx: 0, qy: 0, qz: s, qw: c, hx: 0.5, hy: 0.1, hz: 0.2 } as never);
    // Straight up through its middle it is 0.1/cos45 ≈ 0.14 thick.
    expect(f.top).toBeLessThan(0.5 + 0.16);
  });
});

describe('a broken building keeps no invisible collider where it is gone (pieces rested on thin air)', () => {
  it('a box-collider house broken at one end: the collider there comes down, the standing end stays solid', () => {
    const h = new HeightWorld({ heightAt: () => 0 });
    const b = new Breakables(h);
    const { target } = house();
    target.footprints = [{ kind: 'box', x: 10, z: 10, hw: 2, hd: 2, top: 6 }];
    h.add(...target.footprints);
    b.register(target);
    b.damageAt(11.6, 3, 11.6, 3, 'skill');
    const top = (x: number, z: number) => h.heightAt(x, z, 20);
    expect(b.entries[0].state).toBe('broken');
    expect(top(11.7, 11.7)).toBeLessThan(1);
    expect(top(8.3, 8.3)).toBeGreaterThan(4);
  });
});

describe('rubble colliders do not flicker (walking over rubble "bugged out")', () => {
  it('a piece gets its collider only after it has rested a moment, and keeps it while it rests', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    h.add(...target.footprints);
    b.register(target);
    b.damageAt(10, 3, 10, 6, 'burst');
    let adds = 0;
    const add = h.add;
    h.add = (...f: unknown[]) => { adds += f.length; add(...f); };
    for (let t = 0; t < 12; t += 0.05) b.update(0.05, { x: 0, z: 0 });
    const boxes = h.added.filter((f) => (f as { kind: string }).kind === 'box').length;
    // Each resting piece added once (a flicker adds it again and again).
    expect(adds).toBeLessThanOrEqual(boxes * 1.5 + 5); // (a piece knocked awake again may add once more; a flicker was 30x)
  });
});

describe('takeWhole (Telekinesis lifts a building in one piece, playtest 2026-11-17)', () => {
  it('its colliders leave while it is held; set down elsewhere, it stands there, solid, and nothing broke', () => {
    const h = world();
    const b = new Breakables(h);
    const { target, root } = house();
    h.add(...target.footprints);
    b.register(target);
    const held = b.takeWhole(10, 10)!;
    expect(held).toBeTruthy();
    expect(h.added.length).toBe(0);
    held.move(14, 3, 12, 0.1, 0);
    root.updateMatrixWorld(true);
    expect(root.getWorldPosition(new Vector3()).distanceTo(new Vector3(14, 3, 12))).toBeLessThan(1e-6);
    held.land(30, 0, 25);
    expect(root.getWorldPosition(new Vector3()).distanceTo(new Vector3(30, 0, 25))).toBeLessThan(1e-6);
    expect(root.rotation.x).toBe(0);
    expect(h.added.length).toBe(1);
    const f = h.added[0] as { x: number; z: number };
    expect(f.x).toBeCloseTo(30);
    expect(f.z).toBeCloseTo(25);
    expect(b.entries[0].state).toBe('intact');
    expect(Math.hypot(b.entries[0].x - 30, b.entries[0].z - 25)).toBeLessThan(1e-6);
    // A blow at its new place reaches it.
    expect(b.near(30, 25, 1).length).toBe(1);
  });
  it('nothing to lift: a broken one, a castle, a flower', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    b.register(target);
    expect(b.takeWhole(40, 40)).toBeNull();
  });
});

describe('takeWhole: while held', () => {
  it('no blow reaches it and it is not rebuilt where it stood', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    h.add(...target.footprints);
    b.register(target);
    const held = b.takeWhole(10, 10)!;
    expect(b.near(10, 10, 3).length).toBe(0);
    for (let t = 0; t < 120; t += 1) b.update(1, { x: 500, z: 500 }, () => false);
    expect(h.added.length).toBe(0);
    held.land(10, 0, 10);
    expect(b.near(10, 10, 3).length).toBe(1);
  });
});

describe('standingReach (review: trimmed colliders sank 0.7 m under a tall thin wall block)', () => {
  it('a tall thin block keeps its full height, and reaches as far as its long side', () => {
    const r = standingReach({ half: { x: 0.5, y: 1.5, z: 0.15 }, q: new Quaternion() });
    expect(r.top).toBeCloseTo(1.5, 5);
    expect(r.r).toBeCloseTo(0.5, 5);
    const g = trimGrid(grid(), [{ x: 0, y: 1.5, z: 0, r: r.r, top: r.top }]);
    const i = Math.floor((0 - g.minX) / g.cell), k = Math.floor((0 - g.minZ) / g.cell);
    expect(g.base + g.data[(k * g.nx + i) * 3 + 2] * g.unit).toBeGreaterThan(2.9);
  });
});

describe('the same broken world on every screen (playtest 2026-11-20)', () => {
  const trimmed = (h: ReturnType<typeof world>) => JSON.stringify(h.added);

  it('two machines given the same blows on the same house keep the same colliders', () => {
    const run = () => {
      const h = world();
      const b = new Breakables(h);
      b.shared(true);
      const { target } = house();
      h.add(...target.footprints);
      b.register(target);
      b.damageAt(10, 1, 12, 1.5, 'spell');
      b.damageAt(11, 2, 10, 1.2, 'skill');
      return trimmed(h);
    };
    expect(run()).toBe(run());
  });

  it('a house rebuilt in a session breaks the same way again, so a friend who joins later cuts it alike', () => {
    const h = world();
    const b = new Breakables(h);
    b.shared(true);
    const { target } = house();
    h.add(...target.footprints);
    const e = b.register(target);
    const v = e.variant;
    b.setState(b.keyOf(e), 'rubble');
    b.setState(b.keyOf(e), 'intact');
    expect(e.variant).toBe(v);
  });

  it('rubble is never solid in a session: what is the same everywhere is all that can block', () => {
    const h = world();
    const b = new Breakables(h);
    b.shared(true);
    const { target } = house();
    h.add(...target.footprints);
    b.register(target);
    for (let i = 0; i < 3; i++) b.damageAt(10, 3, 10, 6, 'burst');
    for (let t = 0; t < 12; t += 0.05) b.update(0.05, { x: 0, z: 0 });
    expect(h.added.filter((f) => (f as { rubble?: boolean }).rubble).length).toBe(0);
  });

  it('the host says when a house is down or back: a guest follows, and rebuilds nothing on its own', () => {
    const h = world();
    const b = new Breakables(h);
    b.shared(true, true);
    const { target } = house();
    h.add(...target.footprints);
    const e = b.register(target);
    const states: string[] = [];
    b.onState = (x) => states.push(x.state);
    b.setState(b.keyOf(e), 'rubble');
    expect(e.state).toBe('rubble');
    expect(h.added.length).toBe(0);
    for (let t = 0; t < 400; t += 1) b.update(1, { x: 999, z: 999 }, () => false);
    expect(e.state).toBe('rubble');
    b.setState(b.keyOf(e), 'intact');
    expect(e.state).toBe('intact');
    expect(h.added).toContain(target.footprints[0]);
  });

  it('the host tells the others whenever a house comes down or goes back up', () => {
    const h = world();
    const b = new Breakables(h);
    b.shared(true);
    const { target } = house();
    h.add(...target.footprints);
    b.register(target);
    const seen: string[] = [];
    b.onState = (x) => seen.push(x.state);
    b.damageAt(10, 2.4, 10, 3.2, 'burst');
    expect(seen).toEqual(['rubble']);
    for (let t = 0; t < 400; t += 1) b.update(1, { x: 999, z: 999 }, () => false);
    expect(seen).toEqual(['rubble', 'intact']);
  });

  it('rebuilds wait until no player at all is near', () => {
    const h = world();
    const b = new Breakables(h);
    b.shared(true);
    b.others = () => [{ x: 12, z: 10 }];
    const { target } = house();
    h.add(...target.footprints);
    const e = b.register(target);
    b.damageAt(10, 2.4, 10, 3.2, 'burst');
    for (let t = 0; t < 400; t += 1) b.update(1, { x: 999, z: 999 }, () => false);
    expect(e.state).toBe('rubble');
    b.others = () => [];
    b.update(1, { x: 999, z: 999 }, () => false);
    expect(e.state).toBe('intact');
  });

  it('a house thrown on one machine lands in the same place on the others', () => {
    const h = world();
    const b = new Breakables(h);
    b.shared(true, true);
    const { target } = house();
    h.add(...target.footprints);
    const e = b.register(target);
    const key = b.keyOf(e);
    const x0 = target.footprints[0].x;
    b.remoteLift(key);
    expect(h.added.length).toBe(0);
    b.remoteLand(key, 20, 0, 14);
    expect(h.added.length).toBe(1);
    expect((h.added[0] as { x: number }).x).toBeCloseTo(x0 + 10);
    expect(e.x).toBeCloseTo(20);
  });

  it('a guest\'s rubble the host does not have goes back up once the host\'s list says so (review 2026-11-20)', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    h.add(...target.footprints);
    const e = b.register(target);
    b.damageAt(10, 2.4, 10, 3.2, 'burst');
    expect(e.state).toBe('rubble');
    b.shared(true, true);
    b.update(2, { x: 999, z: 999 }, () => false);
    // (The host has it standing: its list of what is down leaves it out.)
    b.reconcile([]);
    expect(e.state).toBe('intact');
    expect(h.added).toContain(target.footprints[0]);
    b.reconcile([b.keyOf(e)]);
    expect(e.state).toBe('rubble');
  });

  it('two things at the same spot have different names', () => {
    const h = world();
    const b = new Breakables(h);
    const one = house(), two = house();
    two.target.id = 'lantern';
    const a = b.register(one.target), c = b.register(two.target);
    expect(b.keyOf(a)).not.toBe(b.keyOf(c));
    expect(b.find(b.keyOf(a))).toBe(a);
    expect(b.find(b.keyOf(c))).toBe(c);
  });

  it('a house another player was holding is set back down where it was when they go', () => {
    const h = world();
    const b = new Breakables(h);
    b.shared(true, true);
    const { target } = house();
    h.add(...target.footprints);
    const e = b.register(target);
    const x0 = target.footprints[0].x;
    b.remoteLift(b.keyOf(e), 2);
    expect(h.added.length).toBe(0);
    b.releaseFrom(2);
    expect(h.added.length).toBe(1);
    expect((h.added[0] as { x: number }).x).toBeCloseTo(x0);
    expect(target.object.visible).toBe(true);
  });
});


describe('Cleave on a house', () => {
  it('cleave swaps its colliders for what is left; a later break cuts its own pieces; uncleave puts the whole back', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    h.add(...target.footprints);
    b.register(target);
    const e = b.entries[0];
    const left = { ...grid(), top: 3 };
    b.cleave(e, [left], 'c1');
    expect(h.added).toEqual([left]);
    expect(e.cutKey).toBe('c1');
    b.uncleave(e);
    expect(h.added).toEqual(target.footprints);
    expect(e.cutKey).toBeUndefined();
  });

  it('a rebuild forgets the cut', () => {
    const h = world();
    const b = new Breakables(h);
    const { target } = house();
    h.add(...target.footprints);
    b.register(target);
    const e = b.entries[0];
    b.cleave(e, [{ ...grid(), top: 3 }], 'c1');
    b.damageAt(10, 2.4, 10, 3.2, 'burst');
    expect(e.state).toBe('rubble');
    for (let t = 0; t < 400 && e.state !== 'intact'; t += 1) b.update(1, { x: 500, z: 500 }, () => false);
    expect(e.state).toBe('intact');
    expect(e.cutKey).toBeUndefined();
  });
});

describe('what a building stands on, for whether it can break (review W3, round 10)', () => {
  it('in a realm with no sculpted ground, the realm\'s own floor (its y), not the island terrain far below at those x, z', async () => {
    const { breakGround } = await import('./Breakables');
    // (The Bone Quarter: no sculpt, floor at y 0; the island terrain at x 1000 is the abyss.)
    expect(breakGround(null, 0, () => -120)).toBe(0);
  });
  it('a sculpted realm\'s ground wins, and the island uses its terrain', async () => {
    const { breakGround } = await import('./Breakables');
    expect(breakGround(4.5, 0, () => -120)).toBe(4.5);
    expect(breakGround(null, undefined, () => 2.2)).toBe(2.2);
  });
});
