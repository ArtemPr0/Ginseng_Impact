import { describe, expect, it } from 'vitest';
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { GeraldArms, ARMS } from './GeraldArms';

const tentacle = () => { const g = new Group(); g.add(new Mesh(new CylinderGeometry(0.05, 0.5, 9, 8, 24), new MeshStandardMaterial())); return g; };
const drive = (a: GeraldArms, body: Group, s: Partial<Parameters<GeraldArms['drive']>[1]>, secs: number) => {
  for (let t = 0; t < secs; t += 1 / 30) a.drive(1 / 30, { state: 'chase', attack: null, mark: { x: 0, y: 0, z: 0 }, moving: false, ground: -3, hold: null, ...s });
  body.updateMatrixWorld(true);
};
const tipWorld = (a: GeraldArms, i: number) => { const c = a.chains[i], n = c.x.length - 1; return a.object.localToWorld(new Vector3(c.x[n], c.y[n], c.z[n])); };

describe('Big Gerald\'s eight arms (round 2 of the co-op playtest, 2026-11-21)', () => {
  it('at rest they sprawl down and out onto the ground under him', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    drive(a, body, {}, 2);
    expect(a.chains.length).toBe(ARMS.count);
    for (let i = 0; i < ARMS.count; i++) {
      const t = tipWorld(a, i);
      expect(t.y).toBeLessThan(-1.5);
      expect(Math.hypot(t.x, t.z)).toBeGreaterThan(3);
    }
  });
  it('one arm reaches whom he holds and keeps them, wherever they are swung', () => {
    const body = new Group(); body.position.set(10, 0, 0); body.rotation.y = 1; const a = new GeraldArms(tentacle()); body.add(a.object);
    drive(a, body, { hold: { x: 16, y: 6, z: 2 } }, 1.5);
    const best = Math.min(...a.chains.map((_c, i) => tipWorld(a, i).distanceTo(new Vector3(16, 6, 2))));
    expect(best).toBeLessThan(0.6);
  });
  it('a slam brings the arm nearest the mark down onto it', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    drive(a, body, {}, 0.5);
    a.slamAt(6, -3, 0, 0.2);
    drive(a, body, {}, 0.45);
    const best = Math.min(...a.chains.map((_c, i) => tipWorld(a, i).distanceTo(new Vector3(6, -3, 0))));
    expect(best).toBeLessThan(1.2);
  });
});
