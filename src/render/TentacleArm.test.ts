import { describe, expect, it } from 'vitest';
import { BoxGeometry, CylinderGeometry, MeshStandardMaterial, Vector3 } from 'three';
import { Chain } from '../combat/Fabrik';
import { TentacleArm, alongAxis } from './TentacleArm';

describe('a tentacle skinned to a FABRIK chain (Big Gerald, the Warden\'s whip; 2026-11-21)', () => {
  it('finds the long axis and the thick end of a mesh lying along x, its thick end at +x', () => {
    const g = new CylinderGeometry(0.05, 0.4, 4, 12, 20); // top thin, bottom thick, along y
    g.rotateZ(Math.PI / 2); // bottom (thick) now at +x
    const a = alongAxis(g);
    expect(a.axis).toBe(0);
    expect(a.sign).toBe(-1); // base at +x: runs toward -x
    expect(a.length).toBeCloseTo(4, 3);
  });
  it('a vertex at the tip follows the chain\'s tip when the chain bends', () => {
    const g = new CylinderGeometry(0.05, 0.4, 4, 8, 24);
    const arm = new TentacleArm(g, new MeshStandardMaterial(), 12, 8);
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 12, 8);
    c.x[12] = 8; c.y[12] = 0; // bend: point the chain sideways
    for (let i = 1; i <= 12; i++) { c.x[i] = (i / 12) * 8; c.y[i] = 0; c.z[i] = 0; }
    arm.pose(c);
    arm.object.updateMatrixWorld(true);
    arm.mesh.skeleton.update();
    // The far end of the mesh (its tip) is where the chain ends.
    const pos = g.getAttribute('position');
    let tip = 0;
    for (let i = 1; i < pos.count; i++) if (pos.getY(i) > pos.getY(tip)) tip = i;
    const v = arm.mesh.getVertexPosition(tip, new Vector3()).applyMatrix4(arm.mesh.matrixWorld);
    expect(v.x).toBeGreaterThan(7.3);
    expect(Math.abs(v.y)).toBeLessThan(0.6);
  });
  it('a box that is not long in any way still builds (no crash, no NaN)', () => {
    const arm = new TentacleArm(new BoxGeometry(1, 1, 1), new MeshStandardMaterial(), 4, 2);
    arm.pose(Chain.straight({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 4, 2));
    expect(Number.isFinite(arm.mesh.skeleton.bones[2].position.y)).toBe(true);
  });
});

describe('a loaded model\'s mesh as the arm\'s source', () => {
  it('takes the first mesh with its node transform baked in', async () => {
    const { Group, Mesh } = await import('three');
    const { armSource } = await import('./TentacleArm');
    const root = new Group();
    const m = new Mesh(new CylinderGeometry(0.1, 0.1, 2, 6), new MeshStandardMaterial());
    m.position.set(5, 0, 0);
    root.add(m);
    const s = armSource(root)!;
    s.geometry.computeBoundingBox();
    expect(s.geometry.boundingBox!.min.x).toBeGreaterThan(4.8);
    expect(armSource(new Group())).toBeNull();
  });
});

// The playtest of 2026-11-28: wound round a body, the skin must twist along the coil, never flip or pinch: each bone
// turns from the one before by only its bend (parallel transport), not from straight up each time.
describe('TentacleArm.pose twist', () => {
  it('turns each bone from the last by no more than the bend between them', () => {
    const arm = new TentacleArm(new CylinderGeometry(0.05, 0.4, 4, 8, 48), new MeshStandardMaterial(), 24, 9);
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 24, 9);
    // A tight helix (a coil): every joint round the y axis.
    for (let i = 0; i <= 24; i++) { const a = i * 0.8; c.x[i] = Math.cos(a) * 0.5; c.z[i] = Math.sin(a) * 0.5; c.y[i] = i * 0.1; }
    arm.pose(c);
    const bones = arm.mesh.skeleton.bones;
    const d = (i: number) => new Vector3(c.x[i + 1] - c.x[i], c.y[i + 1] - c.y[i], c.z[i + 1] - c.z[i]).normalize();
    for (let i = 1; i < 23; i++) {
      const bend = d(i - 1).angleTo(d(i));
      expect(bones[i].quaternion.angleTo(bones[i - 1].quaternion)).toBeLessThan(bend + 0.02);
    }
  });
});

describe('TentacleArm girth (2026-11-29: the new tentacle mesh is stockier; its arms were trunks)', () => {
  it('thins the arm across, keeping its length', () => {
    const src = new CylinderGeometry(0.5, 1, 8, 12, 8);
    const thick = new TentacleArm(src, new MeshStandardMaterial(), 8, 10);
    const thin = new TentacleArm(src, new MeshStandardMaterial(), 8, 10, 0.5);
    const box = (a: TentacleArm) => { const g = a.mesh.geometry; g.computeBoundingBox(); return g.boundingBox!; };
    const a = box(thick), b = box(thin);
    expect(b.max.y - b.min.y).toBeCloseTo(a.max.y - a.min.y, 3);
    expect(b.max.x - b.min.x).toBeCloseTo((a.max.x - a.min.x) * 0.5, 3);
  });
});
