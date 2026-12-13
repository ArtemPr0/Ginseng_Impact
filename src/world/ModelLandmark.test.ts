import { describe, expect, it, vi } from 'vitest';
import { Group, Vector3 } from 'three';

vi.mock('../models/ModelRig', () => ({
  loadModelOrWarn: () => Promise.resolve({}),
  yawToRotation: (y: number) => y,
  ModelRig: class { root = new Group(); playing = false; update() {} play() {} },
}));

vi.mock('../models/Placeholder', () => ({
  SHOW_PLACEHOLDERS: false,
  MissingModelPlaceholder: class { group = new Group(); update() {} },
}));

import { modelLandmark } from './ModelLandmark';

describe('modelLandmark breathe', () => {
  it('keeps a tilt set in onLoad (the drowned houses lean) instead of overwriting rotation.z', async () => {
    const lm = modelLandmark('sunken-test', 0, 0, 0, { collider: 'none', onLoad: (m) => { m.root.rotation.z = 0.2; } });
    await new Promise((r) => setTimeout(r, 0));
    expect(lm.model).not.toBeNull();
    for (let i = 0; i < 30; i++) lm.update!(0.1, new Vector3());
    const z = lm.model!.root.rotation.z;
    expect(Math.abs(z - 0.2)).toBeLessThanOrEqual(0.0100001);
  });
});
