import { describe, expect, it } from 'vitest';
import { Bone, BoxGeometry, Float32BufferAttribute, Group, MeshStandardMaterial, Skeleton, SkinnedMesh, Uint16BufferAttribute, type Material, type Object3D } from 'three';
import { Gore, collapseKick } from './Gore';
import type { Enemy } from './Enemy';

/** A 2 m box mob skinned to hips → spine → head (top) and spine → left forearm (x > 0.3). */
function mob(): Enemy {
  const geo = new BoxGeometry(1, 2, 0.4, 6, 12, 2).translate(0, 1, 0);
  const pos = geo.attributes.position;
  const idx: number[] = [], w: number[] = [];
  for (let i = 0; i < pos.count; i++) { idx.push(pos.getY(i) > 1.5 ? 2 : pos.getX(i) > 0.3 ? 3 : 1, 0, 0, 0); w.push(1, 0, 0, 0); }
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new Float32BufferAttribute(w, 4));
  const hips = new Bone(); hips.name = 'mixamorigHips';
  const spine = new Bone(); spine.name = 'mixamorigSpine'; spine.position.y = 1;
  const head = new Bone(); head.name = 'mixamorigHead'; head.position.y = 0.5;
  const arm = new Bone(); arm.name = 'mixamorigLeftForeArm'; arm.position.x = 0.3;
  hips.add(spine); spine.add(head, arm);
  const mesh = new SkinnedMesh(geo, new MeshStandardMaterial({ color: 0x7799aa }));
  const root = new Group();
  root.add(mesh, hips);
  root.updateMatrixWorld(true);
  mesh.bind(new Skeleton([hips, spine, head, arm]));
  const bones = [hips, spine, head, arm];
  return {
    model: { root, bone: (re: RegExp) => bones.find((b) => re.test(b.name)) ?? null },
    def: { kind: 'goblin', element: 'blood' }, lost: new Set<string>(), severed: [], stumps: [], lostArms: 0,
    pos: { x: 0, y: 0, z: 0 },
  } as unknown as Enemy;
}

function reddish(m: Material): boolean {
  const c = (m as MeshStandardMaterial).color;
  return !!c && c.r > c.g * 1.6 && c.r > c.b * 1.6;
}

describe('Gore (award cut, 2026-11-18: no blood, limbs pop off)', () => {
  it('an arm and the head pop off a flesh mob with nothing red anywhere: not the piece, its cap, the stump or the puff', () => {
    const gore = new Gore(() => 0);
    const e = mob();
    expect(gore.sever(e, 'leftArm', { x: 1, z: 0 })).toBe(true);
    expect(gore.sever(e, 'head', { x: 1, z: 0 })).toBe(true);
    for (let i = 0; i < 20; i++) gore.update(0.05);
    const mats: Material[] = [];
    const take = (o: Object3D) => o.traverse((x) => { const m = (x as { material?: Material | Material[] }).material; if (m) mats.push(...(Array.isArray(m) ? m : [m])); });
    take(gore.group);
    for (const s of e.stumps) take(s);
    expect(mats.length).toBeGreaterThan(0);
    expect(mats.filter(reddish)).toEqual([]);
    expect('blood' in gore).toBe(false);
  });
});

describe('Gore: no white "blood" (playtest 2026-11-18)', () => {
  const live = (gore: Gore) => gore.spray.group.children.reduce((n, m) => n + ((m as unknown as { count: number }).count ?? 0), 0);
  for (const kind of ['grave-skeleton', 'goblin']) {
    it(`a ${kind}'s arm and head just come off: no cap on the stump, no dust or motes flying`, () => {
      const gore = new Gore(() => 0);
      const e = mob();
      (e.def as { kind: string }).kind = kind;
      expect(gore.sever(e, 'leftArm', { x: 1, z: 0 })).toBe(true);
      expect(gore.sever(e, 'head', { x: 1, z: 0 })).toBe(true);
      let most = 0;
      for (let i = 0; i < 20; i++) { gore.update(0.05); most = Math.max(most, live(gore)); }
      if (kind === 'grave-skeleton') expect(e.stumps).toEqual([]);
      expect(most).toBe(0);
    });
  }
});

describe('collapseKick: a skeleton killed drops into a heap, strings cut (playtest 2026-11-18)', () => {
  const kb = { x: 1, z: 0 };
  it('its pieces drop more than fly: slow sideways, barely up', () => {
    for (let g = 0; g < 10; g++) {
      const v = collapseKick(g, 0, kb, 1);
      expect(Math.hypot(v.x, v.z)).toBeLessThan(2.2);
      expect(v.y).toBeLessThan(2);
    }
  });
  it('the skull pops up and rolls on along the blow; the ribs fall straight down', () => {
    const skull = collapseKick(0, 0, kb, 1), ribs = collapseKick(1, 0, kb, 1);
    expect(skull.y).toBeGreaterThan(ribs.y + 0.8);
    expect(skull.x).toBeGreaterThan(ribs.x);
  });
  it('arms fall out to their own sides (facing +x, its left is -z)', () => {
    expect(collapseKick(2, 0, { x: 0, z: 0 }, 1).z).toBeLessThan(-0.3);
    expect(collapseKick(4, 0, { x: 0, z: 0 }, 1).z).toBeGreaterThan(0.3);
  });
  it('a heavy blow throws it further along the blow', () => {
    expect(collapseKick(1, 0, kb, 1.3).x).toBeGreaterThan(collapseKick(1, 0, kb, 1).x);
  });
});
