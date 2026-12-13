import { describe, expect, it, vi } from 'vitest';

// World.ts builds a few canvas textures at import time (the carriage's smoke): a do-nothing 2D canvas is enough here.
vi.hoisted(() => {
  const noop = (): unknown => ctx;
  const ctx: unknown = new Proxy(noop, { get: (_t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k === 'measureText' ? () => ({ width: 1 }) : noop), set: () => true });
  const canvas = () => ({ width: 1, height: 1, style: {}, getContext: () => ctx, addEventListener() {}, toDataURL: () => '' });
  (globalThis as { document?: unknown }).document ??= { createElement: canvas, createElementNS: canvas, body: { appendChild() {} } };
});
import { Group } from 'three';
import { World } from './World';

type SproutThis = { floraById: Map<string, unknown> };
const sprout = (self: SproutThis, ids: string[]) => (World.prototype.sprout as (this: SproutThis, ids: string[]) => ReturnType<World['sprout']>).call(self, ids);

describe('World.sprout', () => {
  it('returns null (no throw) when none of the flora ids has been placed', () => {
    expect(sprout({ floraById: new Map() }, ['flower-tree', 'pod-tree'])).toBeNull();
  });

  it('skips an unplaced id and grows the next one that is loaded', () => {
    const o = new Group();
    o.position.set(5, 1, 7);
    const set = { instanceObject: () => o, group: Object.assign(new Group(), { userData: { placements: [{ x: 5, y: 1, z: 7 }] } }) };
    const got = sprout({ floraById: new Map([['pod-tree', set]]) }, ['flower-tree', 'pod-tree']);
    expect(got).not.toBeNull();
    expect(got!.object.children[0]).toBe(o);
    expect(o.position.toArray()).toEqual([0, 0, 0]);
  });

  it('a set without placements is skipped, not crashed on', () => {
    const set = { instanceObject: () => new Group(), group: Object.assign(new Group(), { userData: {} }) };
    expect(sprout({ floraById: new Map([['pod-tree', set]]) }, ['pod-tree'])).toBeNull();
  });
});
