import { describe, expect, it } from 'vitest';
import { Object3D, Quaternion, Vector3 } from 'three';
import { BoneBend } from './BoneBend';

// Sir Bonesworth slumped on his throne without his crown (the playtest of 2026-11-22): bends laid over a clip each
// frame. A clip that leaves a bone alone (a still pose) must not have the bend piled up on it frame after frame.
describe('BoneBend: a bend over whatever the clip did this frame', () => {
  const rig = () => { const root = new Object3D(); const spine = new Object3D(); spine.position.y = 1; root.add(spine); const head = new Object3D(); head.position.y = 0.5; spine.add(head); return { root, spine, head }; };
  const tip = (o: Object3D) => { o.updateWorldMatrix(true, true); return o.getWorldPosition(new Vector3()); };
  it('tips a bone forward about a world axis, the same amount every frame on a still pose', () => {
    const { root, spine, head } = rig();
    const b = new BoneBend();
    b.bend(spine, new Vector3(1, 0, 0), 0.5);
   
    const once = tip(head).clone();
    expect(once.z).toBeGreaterThan(0.2);
    for (let i = 0; i < 5; i++) { b.bend(spine, new Vector3(1, 0, 0), 0.5); }
    expect(tip(head).distanceTo(once)).toBeLessThan(1e-6);
    root.updateWorldMatrix(true, true);
  });
  it('a clip that writes the bone again gets the bend on top of its new pose', () => {
    const { spine, head } = rig();
    const b = new BoneBend();
    b.bend(spine, new Vector3(1, 0, 0), 0.5);
    spine.quaternion.copy(new Quaternion());
    b.bend(spine, new Vector3(1, 0, 0), 0.5);
    expect(tip(head).z).toBeCloseTo(Math.sin(0.5) * 0.5, 5);
  });
  it('lets go: the bone is back as the clip left it', () => {
    const { spine } = rig();
    const b = new BoneBend();
    b.bend(spine, new Vector3(1, 0, 0), 0.5);
    b.release();
    expect(spine.quaternion.angleTo(new Quaternion())).toBeLessThan(1e-6);
  });
});

describe('boneIn: a bone looked up in a body whose model may still be loading (the playtest of 2026-11-22)', () => {
  it('a miss is not remembered: once the model is in, the bone is found', async () => {
    const { boneIn } = await import('./BoneBend');
    const body = new Object3D();
    expect(boneIn(body, /headtop_end$/i)).toBeNull();
    const top = new Object3D(); top.name = 'HeadTop_End';
    const model = new Object3D(); model.add(top); body.add(model);
    expect(boneIn(body, /headtop_end$/i)).toBe(top);
    // (Found once, kept: no walk of the body every frame.)
    model.remove(top);
    expect(boneIn(body, /headtop_end$/i)).toBe(top);
  });
});
