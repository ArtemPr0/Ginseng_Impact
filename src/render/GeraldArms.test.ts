import { describe, expect, it } from 'vitest';
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { GeraldArms, ARMS, BODY, STUMPS, suckerRoll } from './GeraldArms';
import { HOLD, holdAt } from '../combat/Gerald';
import { Quaternion } from 'three';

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

describe('Big Gerald\'s arms grow out of his body\'s own stumps (the user, 2026-12-26: "the tentacles are not properly attached to the main body ... and go inside main body mesh")', () => {
  const REST = { state: 'chase', attack: null, mark: { x: 0, y: 0, z: 0 }, moving: false, ground: -3.2, hold: null } as const;
  const joint = (a: GeraldArms, i: number, j: number) => new Vector3(a.chains[i].x[j], a.chains[i].y[j], a.chains[i].z[j]);
  /** How deep `p` is inside one of his body's volumes (under 1: inside). */
  const clear = (p: Vector3) => Math.min(...BODY.map((b) => Math.hypot((p.x - b.at[0]) / b.r[0], (p.y - b.at[1]) / b.r[1], (p.z - b.at[2]) / b.r[2])));

  it('has a stump for every arm, each pointing down and out from under him', () => {
    expect(STUMPS.length).toBe(ARMS.count);
    for (const s of STUMPS) {
      expect(Math.hypot(...s.dir)).toBeCloseTo(1, 2);
      expect(s.dir[1]).toBeLessThan(-0.3);
      expect(s.r).toBeGreaterThan(0.25);
    }
  });

  it('each arm starts inside its own stump and leaves it along the stump\'s own line', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    drive(a, body, { ground: -3.2 }, 2);
    const bone = ARMS.length / ARMS.bones;
    for (let i = 0; i < ARMS.count; i++) {
      const s = STUMPS[i];
      for (let j = 0; j <= ARMS.lead; j++) {
        const k = j * bone - ARMS.sink;
        expect(joint(a, i, j).distanceTo(new Vector3(s.at[0] + s.dir[0] * k, s.at[1] + s.dir[1] * k, s.at[2] + s.dir[2] * k))).toBeLessThan(1e-6);
      }
      // (Its thick end is buried in the stump, and it is out of it by the end of its stiff start.)
      expect(ARMS.sink).toBeGreaterThan(0.2);
      expect(ARMS.lead * bone - ARMS.sink).toBeGreaterThan(0.2);
    }
  });

  it('is as thick as its stump where it leaves it (it was nearly twice that, swallowing the stump)', () => {
    const a = new GeraldArms(tentacle());
    for (let i = 0; i < ARMS.count; i++) {
      const pos = a.meshOf(i)!.geometry.getAttribute('position');
      let r = 0, n = 0;
      for (let v = 0; v < pos.count; v++) if (pos.getY(v) < 0.8) { r += Math.hypot(pos.getX(v), pos.getZ(v)); n++; }
      expect(r / n).toBeGreaterThan(STUMPS[i].r * 0.8);
      expect(r / n).toBeLessThan(STUMPS[i].r * 1.02);
    }
  });

  it('its roots move with his body as it breathes, bobs and tilts', () => {
    const holder = new Group(); const a = new GeraldArms(tentacle()); holder.add(a.object);
    const model = new Group(); holder.add(model); a.setBody(model);
    model.position.set(0, 0.3, 0); model.rotation.set(0.1, 0, -0.05);
    a.drive(1 / 30, { ...REST });
    model.updateMatrix();
    for (let i = 0; i < ARMS.count; i++) {
      const s = STUMPS[i];
      const want = new Vector3(s.at[0] - s.dir[0] * ARMS.sink, s.at[1] - s.dir[1] * ARMS.sink, s.at[2] - s.dir[2] * ARMS.sink).applyMatrix4(model.matrix);
      expect(joint(a, i, 0).distanceTo(want)).toBeLessThan(1e-3);
    }
  });

  it('at rest each arm lies out on its own stump\'s side of him (none crossing under his body)', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    drive(a, body, { ground: -3.2 }, 3);
    for (let i = 0; i < ARMS.count; i++) {
      const s = STUMPS[i], t = joint(a, i, ARMS.bones - 8);
      const want = Math.atan2(s.dir[2], s.dir[0]), got = Math.atan2(t.z - s.at[2], t.x - s.at[0]);
      expect(Math.abs(Math.atan2(Math.sin(got - want), Math.cos(got - want)))).toBeLessThan(0.7);
    }
  });

  it('no arm passes through his body: at rest, raised for a slam behind him, or swinging whom he holds all the way round', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    let worst = Infinity;
    const check = () => { for (let i = 0; i < ARMS.count; i++) for (let j = ARMS.lead + 1; j <= ARMS.bones; j++) worst = Math.min(worst, clear(joint(a, i, j))); };
    for (let t = 0; t < 2; t += 1 / 30) { a.drive(1 / 30, { ...REST }); check(); }
    // A slam on a mark behind his mantle.
    a.slamAt(0.5, -3.2, -7, 0.6);
    for (let t = 0; t < 1.6; t += 1 / 30) { a.drive(1 / 30, { ...REST }); check(); }
    // The whole hold: lifted from in front of him and swung a turn and a quarter round him.
    const start = { x: 1, y: -3.2, z: 7 };
    for (let t = 0; t < HOLD.lift + HOLD.swing; t += 1 / 30) { a.drive(1 / 30, { ...REST, hold: holdAt({ x: 0, y: 0, z: 0 }, start, t) }); check(); }
    expect(worst).toBeGreaterThan(0.97);
  });

  it('a resting arm lies on the seabed: its slack sinks to it and no joint goes under it', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    drive(a, body, { ground: -3.2 }, 4);
    for (let i = 0; i < ARMS.count; i++) {
      const ys = a.chains[i].y.slice(ARMS.lead + 1);
      expect(Math.min(...ys)).toBeGreaterThan(-3.2);
      // (Most of its length is down on the floor, not arched over it.)
      expect(ys.filter((y) => y < -2.6).length).toBeGreaterThan(ARMS.bones * 0.33);
    }
  });

  it('an arm bends smoothly: no bone folds back on the one before it, at rest or raised for a slam (it left its stump at a sharp kink)', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    let worst = 0;
    /** (Up to where a resting arm's tip curls; `whole`: that arm's whole length, the one raised.) */
    const check = (whole = -1) => {
      for (let i = 0; i < ARMS.count; i++) {
        const c = a.chains[i];
        const upTo = i === whole ? ARMS.bones : ARMS.bones - 7;
        for (let j = 1; j < upTo; j++) {
          const u = new Vector3(c.x[j] - c.x[j - 1], c.y[j] - c.y[j - 1], c.z[j] - c.z[j - 1]).normalize();
          const v = new Vector3(c.x[j + 1] - c.x[j], c.y[j + 1] - c.y[j], c.z[j + 1] - c.z[j]).normalize();
          worst = Math.max(worst, u.angleTo(v));
        }
      }
    };
    for (let t = 0; t < 3; t += 1 / 30) { a.drive(1 / 30, { ...REST }); if (t > 1.5) check(); }
    a.slamAt(3, -3.2, 8, 1.0);
    for (let t = 0; t < 0.9; t += 1 / 30) a.drive(1 / 30, { ...REST });
    // (The one raised: its tip is the one up over the mark.)
    const raised = a.chains.map((c) => c.y[ARMS.bones]).reduce((best, y, i, ys) => (y > ys[best] ? i : best), 0);
    expect(a.chains[raised].y[ARMS.bones]).toBeGreaterThan(0);
    check(raised);
    expect(worst).toBeLessThan(ARMS.bend + 0.15);
  });

  it('at rest an arm leaves its stump on a slope, comes down to the seabed a few metres out and lies along it (not straight down like a stilt)', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    drive(a, body, { ground: -3.2 }, 4);
    for (let i = 0; i < ARMS.count; i++) {
      const c = a.chains[i];
      // Where it first comes to the floor: at least 2 m out from where it left the stump.
      const k = c.y.findIndex((y, j) => j > ARMS.lead && y < -2.8);
      expect(k).toBeGreaterThan(ARMS.lead);
      expect(Math.hypot(c.x[k] - c.x[ARMS.lead], c.z[k] - c.z[ARMS.lead])).toBeGreaterThan(2);
    }
  });

  it('never stretches an arm to keep hold: swung round a body that stands still, the arm nearest takes over', () => {
    for (const start of [{ x: 1, y: -3.2, z: 7 }, { x: -6, y: -3.2, z: -2 }, { x: 5, y: -3.2, z: -5 }]) {
      const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
      drive(a, body, { ground: -3.2 }, 1);
      let stretch = 0, held = 0, frames = 0;
      for (let t = 0; t < HOLD.lift + HOLD.swing; t += 1 / 30) {
        const at = holdAt({ x: 0, y: 0, z: 0 }, start, t);
        const hold = { x: at.x, y: at.y + 1, z: at.z };
        a.drive(1 / 30, { ...REST, hold });
        let near = Infinity;
        for (const c of a.chains) for (let j = 0; j < ARMS.bones; j++) {
          stretch = Math.max(stretch, Math.hypot(c.x[j + 1] - c.x[j], c.y[j + 1] - c.y[j], c.z[j + 1] - c.z[j]) / c.bones[j]);
          near = Math.min(near, Math.hypot(c.x[j + 1] - hold.x, c.y[j + 1] - hold.y, c.z[j + 1] - hold.z));
        }
        frames++; if (near < 0.7) held++;
      }
      expect(stretch).toBeLessThan(1.16);
      // (And an arm is on them most of the way round: each one that takes over needs its moment to get there.)
      expect(held / frames).toBeGreaterThan(0.6);
    }
  });

  it('turning with whom he swings (Enemy does it), the arm that took them keeps them the whole way', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    drive(a, body, { ground: -3.2 }, 1);
    const start = { x: 1, y: -3.2, z: 7 };
    const b0 = Math.atan2(start.z, start.x);
    let worst = 0;
    const arms = new Set<number>();
    for (let t = 0; t < HOLD.lift + HOLD.swing; t += 1 / 30) {
      const at = holdAt({ x: 0, y: 0, z: 0 }, start, t);
      const hold = { x: at.x, y: at.y + 1, z: at.z };
      // (three.js turns +x toward -z for a positive turn about y.)
      body.rotation.y = -(Math.atan2(at.z, at.x) - b0);
      body.updateMatrixWorld(true);
      a.drive(1 / 30, { ...REST, hold });
      // Which arm is round their body: the one with a joint nearest their chest (the second is lower, round their legs).
      const local = a.object.worldToLocal(new Vector3(hold.x, hold.y, hold.z));
      const near = a.chains.map((c) => Math.min(...c.x.map((_x, j) => Math.hypot(c.x[j] - local.x, c.y[j] - local.y, c.z[j] - local.z))));
      const best = near.indexOf(Math.min(...near));
      if (t > 0.2) { arms.add(best); worst = Math.max(worst, near[best]); }
    }
    expect(arms.size).toBe(1);
    expect(worst).toBeLessThan(0.6);
  });

  it('the arm that took someone comes onto its coil along it: no fold where its reach meets the coil (the review of 2026-12-26: it turned back on itself there, 85 to 120 degrees)', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    drive(a, body, { ground: -3.2 }, 1);
    const start = { x: 1, y: -3.2, z: 7 };
    const b0 = Math.atan2(start.z, start.x);
    let worst = 0, seen = 0;
    for (let t = 0; t < HOLD.lift + HOLD.swing; t += 1 / 30) {
      const at = holdAt({ x: 0, y: 0, z: 0 }, start, t);
      const hold = { x: at.x, y: at.y + 1, z: at.z };
      body.rotation.y = -(Math.atan2(at.z, at.x) - b0);
      body.updateMatrixWorld(true);
      a.drive(1 / 30, { ...REST, hold });
      if (t < 0.5) continue;
      const local = a.object.worldToLocal(new Vector3(hold.x, hold.y, hold.z));
      const near = a.chains.map((c) => Math.min(...c.x.map((_x, j) => Math.hypot(c.x[j] - local.x, c.y[j] - local.y, c.z[j] - local.z))));
      const c = a.chains[near.indexOf(Math.min(...near))];
      seen++;
      // (Every joint past the stiff start: the reach, where it meets the coil, and the coil's own winding, which turns
      // a little under a radian a joint. Where they meet it may turn more than that, coming up from under whom it
      // holds to wind level round them (1.35 at the most here); turned back the way it came it was 1.83.)
      for (let j = ARMS.lead + 1; j < ARMS.bones; j++) {
        const u = new Vector3(c.x[j] - c.x[j - 1], c.y[j] - c.y[j - 1], c.z[j] - c.z[j - 1]).normalize();
        const v = new Vector3(c.x[j + 1] - c.x[j], c.y[j + 1] - c.y[j], c.z[j + 1] - c.z[j]).normalize();
        worst = Math.max(worst, u.angleTo(v));
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect(worst).toBeLessThan(1.5);
  });

  it('a slam comes down onto its mark where the ground there is lower than under him (the review of 2026-12-26: over a roof, the arm stopped in mid-water at the roof\'s height and the blow still landed)', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    const over = { ...REST, ground: -1.5 };
    for (let t = 0; t < 1.5; t += 1 / 30) a.drive(1 / 30, over);
    const mark = new Vector3(2.5, -4.6, 6);
    a.slamAt(mark.x, mark.y, mark.z, 0.3);
    for (let t = 0; t < 0.75; t += 1 / 30) a.drive(1 / 30, over);
    body.updateMatrixWorld(true);
    const best = Math.min(...a.chains.map((_c, i) => tipWorld(a, i).distanceTo(mark)));
    expect(best).toBeLessThan(0.6);
  });

  it('an arm lies on the ground under itself, not on a plane at the height under his middle (over a roof or a raised wall the arms beside it floated)', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    // He hovers over something 3 m across and 1.7 m high; the seabed round it is at -3.2.
    const groundAt = (x: number, z: number): number => (Math.hypot(x, z) < 1.5 ? -1.5 : -3.2);
    for (let t = 0; t < 4; t += 1 / 30) a.drive(1 / 30, { ...REST, ground: -1.5, groundAt });
    for (let i = 0; i < ARMS.count; i++) {
      const ys = a.chains[i].y.slice(ARMS.lead + 1);
      // (Down on the seabed for a good part of its length, and never under it.)
      expect(Math.min(...ys)).toBeGreaterThan(-3.2);
      expect(ys.filter((y) => y < -2.6).length).toBeGreaterThan(ARMS.bones * 0.25);
    }
  });

  it('an arm shoots out to whom he seizes: on them within a third of a second, never jumped onto them in one frame', () => {
    const body = new Group(); const a = new GeraldArms(tentacle()); body.add(a.object);
    drive(a, body, { ground: -3.2 }, 1);
    const hold = { x: 1, y: -2.2, z: 7 };
    const before = a.chains.map((c) => new Vector3(c.x[ARMS.bones], c.y[ARMS.bones], c.z[ARMS.bones]));
    a.drive(1 / 60, { ...REST, hold });
    // (One frame in: no tip has gone more than a metre and a half.)
    const moved = Math.max(...a.chains.map((c, i) => before[i].distanceTo(new Vector3(c.x[ARMS.bones], c.y[ARMS.bones], c.z[ARMS.bones]))));
    expect(moved).toBeLessThan(1.5);
    for (let t = 0; t < 0.33; t += 1 / 60) a.drive(1 / 60, { ...REST, hold });
    const near = Math.min(...a.chains.flatMap((c) => c.x.map((_x, j) => Math.hypot(c.x[j] - hold.x, c.y[j] - hold.y, c.z[j] - hold.z))));
    expect(near).toBeLessThan(0.5);
    for (const c of a.chains) for (let j = 0; j < ARMS.bones; j++) expect(Math.hypot(c.x[j + 1] - c.x[j], c.y[j + 1] - c.y[j], c.z[j + 1] - c.z[j]) / c.bones[j]).toBeLessThan(1.01);
  });

  it('turns an arm\'s suckers to the underside, as the stump\'s own are', () => {
    for (const s of STUMPS) {
      const d = new Vector3(...s.dir);
      for (const side of [0, 1.3, -2.2]) {
        const roll = suckerRoll(s.dir, side);
        // The mesh's sucker side (bind space, round +y), rolled, then laid along the stump as TentacleArm.pose does.
        const v = new Vector3(Math.cos(side), 0, Math.sin(side)).applyAxisAngle(new Vector3(0, 1, 0), roll).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d));
        const down = new Vector3(0, -1, 0).addScaledVector(d, d.y).normalize();
        expect(v.dot(down)).toBeGreaterThan(0.99);
      }
    }
  });
});
