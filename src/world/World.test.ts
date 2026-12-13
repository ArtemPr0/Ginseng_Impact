import { describe, expect, it, vi } from 'vitest';

// World.ts builds a few canvas textures at import time (the carriage's smoke): a do-nothing 2D canvas is enough here.
vi.hoisted(() => {
  const noop = (): unknown => ctx;
  const ctx: unknown = new Proxy(noop, { get: (_t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k === 'measureText' ? () => ({ width: 1 }) : noop), set: () => true });
  const canvas = () => ({ width: 1, height: 1, style: {}, getContext: () => ctx, addEventListener() {}, toDataURL: () => '' });
  (globalThis as { document?: unknown }).document ??= { createElement: canvas, createElementNS: canvas, body: { appendChild() {} } };
});
import { Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import { mistLayers } from '../render/LeanFx';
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

describe('World.update', () => {
  it('ticks the Lean effects clock everywhere (mist and vortices outside the Lean Quarter drift too)', () => {
    const mist = mistLayers(0, 0, 10, 10, 0, 0xffffff);
    const uTime = ((mist.children[0] as Mesh).material as ShaderMaterial).uniforms.uTime;
    const before = uTime.value as number;
    const stub = {
      here: null, landmarks: [], extras: [], watchers: [], npcs: [], seatFits: [], zoneOf: new Map(),
      showZone() {}, realmGround: { update() {} }, clouds: { update() {} }, craters: { update() {} }, grass: { update() {} },
      breakables: { update() {}, prefetch() {} }, fitSeat() {},
    };
    // Out in the open world (no realm): nowhere near the Lean Quarter.
    (World.prototype.update as (this: unknown, ...a: unknown[]) => void).call(stub, 0.5, new Vector3(0, 0, 0), new Vector3(0, 0, 0), null);
    expect(uTime.value).toBeCloseTo(before + 0.5, 6);
  });
});
