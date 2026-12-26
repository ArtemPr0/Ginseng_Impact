import { describe, expect, it } from 'vitest';
import { Bone, Group, Object3D } from 'three';
import { fitCrown } from './CrownFit';
import { CROWN } from '../world/Crown';

function body(): { root: Group; head: Bone } {
  const root = new Group();
  const hips = new Bone(); hips.name = 'mixamorig:Hips'; hips.position.y = 1;
  const head = new Bone(); head.name = 'mixamorig:Head'; head.position.y = 0.6;
  const top = new Bone(); top.name = 'mixamorig:HeadTop_End'; top.position.y = 0.2;
  root.add(hips); hips.add(head); head.add(top);
  return { root, head };
}

// Review 2026-11-29: the skull's height was kept in world metres, so a wearer scaled after the first fit (squash and
// stretch, a memory actor's holder, an enemy grown in NG+) wore the crown floating or sunk.
describe('fitCrown', () => {
  it('keeps the crown on the skull when the wearer is scaled after the first fit', () => {
    const { root } = body();
    const crown = new Object3D();
    root.updateWorldMatrix(true, true);
    expect(fitCrown(root, crown)).toBe(true);
    const over1 = crown.position.y - 1.6;
    root.scale.setScalar(2);
    root.updateWorldMatrix(true, true);
    fitCrown(root, crown);
    const over2 = crown.position.y - 3.2;
    // (The skull's top doubles; the rim sits the same few centimetres under it.)
    expect(over2 + CROWN.sink).toBeCloseTo((over1 + CROWN.sink) * 2, 4);
  });

  it('sits a given sink under the skull top (the keeper\'s crown rides higher on his narrow skull)', () => {
    const a = body(), b = body();
    const c1 = new Object3D(), c2 = new Object3D();
    a.root.updateWorldMatrix(true, true); b.root.updateWorldMatrix(true, true);
    fitCrown(a.root, c1, 0, 0.06, 0.5);
    fitCrown(b.root, c2, 0, 0.06, 0.5, 0.04);
    expect(c2.position.y - c1.position.y).toBeCloseTo(CROWN.sink - 0.04, 5);
  });

  it('a model with no head bone is no fit, every time', () => {
    const crown = new Object3D();
    const hat = new Group();
    expect(fitCrown(hat, crown)).toBe(false);
    expect(fitCrown(hat, crown)).toBe(false);
  });
});
