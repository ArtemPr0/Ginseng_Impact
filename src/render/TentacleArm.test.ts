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
