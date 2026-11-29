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
      // (Curled up at the tip since 2026-11-28: within a curl's height of the ground at -3.)
      expect(t.y).toBeLessThan(-1.2);
      expect(Math.hypot(t.x, t.z)).toBeGreaterThan(3);
    }
  });
  it('one arm reaches whom he holds and keeps them, wherever they are swung', () => {
    const body = new Group(); body.position.set(10, 0, 0); body.rotation.y = 1; const a = new GeraldArms(tentacle()); body.add(a.object);
    drive(a, body, { hold: { x: 16, y: 6, z: 2 } }, 1.5);
    // (Since 2026-11-28 the arm winds round them: its nearest joint, not its tip, is at their chest.)
    const joints = a.chains.flatMap((c) => c.x.map((_x, j) => a.object.localToWorld(new Vector3(c.x[j], c.y[j], c.z[j]))));
    const best = Math.min(...joints.map((w) => w.distanceTo(new Vector3(16, 6, 2))));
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

describe('Big Gerald wraps whom he holds (the playtest of 2026-11-28: "the tentacle should wrap around the character")', () => {
  it('coils an arm round the held body, over a turn round them at a body\'s width, and a second round their legs', () => {
    const body = new Group(); body.position.set(10, 0, 0); body.rotation.y = 1; const a = new GeraldArms(tentacle()); body.add(a.object);
    const hold = { x: 16, y: 6, z: 2 };
    drive(a, body, { hold }, 1.5);
    const wraps = a.chains.map((c) => {
      let close = 0;
      for (let j = 0; j < c.x.length; j++) {
        const w = a.object.localToWorld(new Vector3(c.x[j], c.y[j], c.z[j]));
        const r = Math.hypot(w.x - hold.x, w.z - hold.z);
        if (r > 0.3 && r < 0.75 && w.y > hold.y - 2.2 && w.y < hold.y + 0.8) close++;
      }
      return close;
    }).sort((p, q) => q - p);
    expect(wraps[0]).toBeGreaterThanOrEqual(8);
    expect(wraps[1]).toBeGreaterThanOrEqual(6);
  });
  it('at rest the arm tips curl up off the ground', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    drive(a, body, {}, 2);
    const curled = a.chains.filter((c) => { const n = c.x.length - 1; return c.y[n] > c.y[n - 6] + 0.2; }).length;
    expect(curled).toBeGreaterThanOrEqual(4);
  });
});

describe('Big Gerald\'s body breathes and squeezes as he inks (2026-11-28)', () => {
  it('breathes at rest; squirt squeezes the mantle, then it fills back out', () => {
    const holder = new Group(); const a = new GeraldArms(tentacle()); holder.add(a.object);
    const bodyModel = new Group(); a.setBody(bodyModel);
    const ys: number[] = [];
    for (let t = 0; t < 5; t += 1 / 30) { a.drive(1 / 30, { state: 'chase', attack: null, mark: { x: 0, y: 0, z: 0 }, moving: false, ground: -3, hold: null }); ys.push(bodyModel.scale.y); }
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.04);
    a.squirt();
    let low = 9;
    for (let t = 0; t < 0.25; t += 1 / 60) { a.drive(1 / 60, { state: 'attack', attack: 'ink', mark: { x: 0, y: 0, z: 0 }, moving: false, ground: -3, hold: null }); low = Math.min(low, bodyModel.scale.x); }
    expect(low).toBeLessThan(0.9);
    for (let t = 0; t < 1.5; t += 1 / 60) a.drive(1 / 60, { state: 'chase', attack: null, mark: { x: 0, y: 0, z: 0 }, moving: false, ground: -3, hold: null });
    expect(bodyModel.scale.x).toBeGreaterThan(0.95);
  });
});
