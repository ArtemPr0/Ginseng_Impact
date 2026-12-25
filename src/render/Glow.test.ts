import type { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { glowSprite, glowTexture, groundGlow } from './Glow';

describe('Glow with no DOM (a test run, a worker): review, round 11', () => {
  it('still hands out a texture, so a missing-model placeholder never throws', () => {
    expect(typeof document).toBe('undefined');
    const t = glowTexture();
    expect(t).toBeTruthy();
    expect(glowTexture()).toBe(t);
    expect(glowSprite(0xffffff, 1).material.map).toBe(t);
    expect((groundGlow(0xffffff, 1).material as MeshBasicMaterial).map).toBe(t);
  });
});
