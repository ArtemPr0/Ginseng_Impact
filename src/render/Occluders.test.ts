import { Group, Mesh, BoxGeometry, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { blocksView, Occluders } from './Occluders';

// The playtest of 2026-11-28: "the camera is walking through an NPC, it blocks the view". A body between the camera and
// the hero fades to see-through, and comes back once it is out of the way.
describe('blocksView', () => {
  const cam = { x: 0, y: 3, z: 10 }, focus = { x: 0, y: 1.4, z: 0 };
  it('is true for a body standing on the line from the camera to the hero', () => {
    expect(blocksView(cam, focus, { x: 0, y: 0, z: 5 }, 0.5, 1.8)).toBe(true);
    expect(blocksView(cam, focus, { x: 0.4, y: 0, z: 8 }, 0.5, 2.6)).toBe(true);
  });
  it('is false off to the side, behind the camera, or past the hero', () => {
    expect(blocksView(cam, focus, { x: 2, y: 0, z: 5 }, 0.5, 1.8)).toBe(false);
    expect(blocksView(cam, focus, { x: 0, y: 0, z: 12 }, 0.5, 1.8)).toBe(false);
    expect(blocksView(cam, focus, { x: 0, y: 0, z: -2 }, 0.5, 1.8)).toBe(false);
  });
  it('is false for a body under the line (a short one well below the camera\'s sight line)', () => {
    expect(blocksView({ x: 0, y: 8, z: 10 }, { x: 0, y: 6, z: 0 }, { x: 0, y: 0, z: 5 }, 0.4, 1.0)).toBe(false);
  });
});

describe('Occluders', () => {
  const body = () => {
    const g = new Group();
    const mat = new MeshStandardMaterial({ color: 0xffffff });
    g.add(new Mesh(new BoxGeometry(1, 1, 1), mat));
    return { g, mat };
  };
  it('fades a blocking body (materials swapped for see-through copies, the shared one untouched), then restores it', () => {
    const o = new Occluders();
    const { g, mat } = body();
    const cam = { x: 0, y: 3, z: 10 }, focus = { x: 0, y: 1.4, z: 0 };
    for (let i = 0; i < 30; i++) o.update(cam, focus, [{ object: g, x: 0, y: 0, z: 5, r: 0.5, h: 1.8 }], 1 / 60);
    const m = g.children[0] as Mesh;
    expect(m.material).not.toBe(mat);
    expect((m.material as MeshStandardMaterial).transparent).toBe(true);
    expect((m.material as MeshStandardMaterial).opacity).toBeLessThan(0.4);
    expect(mat.transparent).toBe(false);
    expect(mat.opacity).toBe(1);
    for (let i = 0; i < 60; i++) o.update(cam, focus, [{ object: g, x: 3, y: 0, z: 5, r: 0.5, h: 1.8 }], 1 / 60);
    expect(m.material).toBe(mat);
  });
});

describe('Occluders keep what the faded body\'s materials do (review 2026-11-29)', () => {
  it('the see-through copy keeps a patched shader, and follows the original\'s hit flash', () => {
    const mat = new MeshStandardMaterial({ emissive: 0x000000 });
    const patch = () => {};
    mat.onBeforeCompile = patch;
    mat.customProgramCacheKey = () => 'glow';
    const mesh = new Mesh(new BoxGeometry(), mat);
    const body = new Group(); body.add(mesh);
    const o = new Occluders();
    const at = { object: body, x: 5, y: 0, z: 0, r: 0.6, h: 2 };
    o.update({ x: 0, y: 1.6, z: 0 }, { x: 10, y: 1.6, z: 0 }, [at], 0.05);
    const copy = mesh.material as MeshStandardMaterial;
    expect(copy).not.toBe(mat);
    expect(copy.onBeforeCompile).toBe(patch);
    expect(copy.customProgramCacheKey()).toBe('glow');
    mat.emissive.setRGB(1, 0, 0); mat.emissiveIntensity = 3;
    o.update({ x: 0, y: 1.6, z: 0 }, { x: 10, y: 1.6, z: 0 }, [at], 0.05);
    expect(copy.emissive.r).toBe(1);
    expect(copy.emissiveIntensity).toBe(3);
  });
});
