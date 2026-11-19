import { Group, PointLight, type Object3D } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { witchStream } from './Stream';

// No GLB fetches or canvases in node.
vi.mock('../models/ModelRig', () => ({ loadModelOrWarn: () => Promise.resolve(null), ModelRig: class {}, yawToRotation: (y: number) => y }));
vi.mock('../characters/Rig', () => ({ Rig: class { root = new Group(); animate() {} } }));
vi.mock('../render/Glow', () => ({ glowSprite: () => Object.assign(new Group(), { name: 'glow' }), glowTexture: () => null }));
vi.mock('./ModelLandmark', () => ({ modelLandmark: () => ({ object: new Group(), footprints: [] }) }));

describe('the witch stream\'s cauldron (playtest 2026-11-19: a green light blocked the trailer\'s village shot)', () => {
  const deckY = 6;
  const lm = witchStream(() => 0, -20, 20, 0, deckY, () => 0, { shoot: () => {}, hurt: () => {} });
  const all: Object3D[] = [];
  lm.object.traverse((o) => all.push(o));

  it('hangs no green fire or lamp in the air over the bridge', () => {
    const over = all.filter((o) => (o.name === 'glow' || o instanceof PointLight) && Math.abs(o.position.z) < 2 && o.position.y > deckY + 1);
    expect(over.map((o) => `${o.name || o.type} at y ${o.position.y.toFixed(1)}`)).toEqual([]);
  });

  it('sends up no glowing bubbles over the deck either (only the water bubbles)', () => {
    lm.update?.(0.5, { x: 0, y: deckY, z: 0 } as never);
    lm.update?.(0.7, { x: 0, y: deckY, z: 0 } as never);
    const high: string[] = [];
    for (const o of all) {
      const pos = (o as { geometry?: { attributes?: { position?: { count: number; getY(i: number): number; getZ(i: number): number } } } }).geometry?.attributes?.position;
      if (!(o as { isPoints?: boolean }).isPoints || !pos) continue;
      for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getZ(i)) < 2 && pos.getY(i) > deckY + 0.5) high.push(`y ${pos.getY(i).toFixed(1)}`);
    }
    expect(high).toEqual([]);
  });
});
