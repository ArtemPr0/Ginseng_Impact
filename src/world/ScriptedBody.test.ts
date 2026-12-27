import { describe, expect, it, vi } from 'vitest';
import { Color, Group, type MeshStandardMaterial, type Texture } from 'three';

vi.mock('../models/Placeholder', () => ({
  SHOW_PLACEHOLDERS: false,
  MissingModelPlaceholder: class { group = new Group(); ticks = 0; update() { this.ticks++; } },
}));

import { ScriptedBody, glowShare, type BodyRig } from './ScriptedBody';

/** A stand-in rig: what was asked of it, and which clips it has. */
function rig(clips = ['idle', 'running', 'fall', 'lie']) {
  const asked: Array<[string, boolean, number, number | undefined]> = [];
  const map = {} as Texture;
  const material = { map, color: new Color(0xd8c8b0), emissiveMap: null as Texture | null, emissive: new Color(0x16224e), emissiveIntensity: 0.42, needsUpdate: false } as unknown as MeshStandardMaterial;
  const r = {
    root: new Group(), ticks: 0, materials: [material],
    play(key: string, once = false, speed = 1, fitTo?: number) { asked.push([key, once, speed, fitTo]); return clips.includes(key); },
    update() { r.ticks++; },
  };
  return { r: r as BodyRig & { ticks: number }, asked, material };
}
/** The file arrives when `arrive` is called. */
function later<T>() {
  let arrive!: (v: T) => void;
  const p = new Promise<T>((res) => { arrive = res; });
  return { p, arrive: async (v: T) => { arrive(v); await p; await Promise.resolve(); } };
}

describe('a body a scene moves by hand (the pilgrims of "Typos infect")', () => {
  it('stands in the group it is given, where it is put, facing the way a mob with that yaw would', async () => {
    const parent = new Group();
    const { r } = rig();
    const b = new ScriptedBody('pilgrim-red', parent, { load: () => Promise.resolve(r) });
    expect(b.root.parent).toBe(parent);
    b.place(3, 0.5, -7, 0.4);
    expect(b.root.position.toArray()).toEqual([3, 0.5, -7]);
    expect(b.root.rotation.y).toBeCloseTo(Math.PI / 2 - 0.4, 9);
    await Promise.resolve();
    expect(r.root.parent).toBe(b.root);
    b.update(0.1);
    expect(r.ticks).toBe(1);
  });

  it('what was asked before its file arrived is played when it does; a looped clip is passed on every time, a one-shot as asked', async () => {
    const { r, asked } = rig();
    const file = later<BodyRig | null>();
    const b = new ScriptedBody('pilgrim-red', new Group(), { load: () => file.p });
    b.play('running', false, 1.3);
    b.play('fall', true, 1, 0.9);
    b.update(0.1);
    expect(asked).toEqual([]);
    await file.arrive(r);
    expect(asked).toEqual([['fall', true, 1, 0.9]]);
    b.play('lie');
    b.play('lie', false, 1);
    b.play('running', false, 1.5);
    expect(asked.slice(1)).toEqual([['lie', false, 1, undefined], ['lie', false, 1, undefined], ['running', false, 1.5, undefined]]);
  });

  it('a clip it has not got leaves it standing idle rather than frozen', async () => {
    const { r, asked } = rig(['idle']);
    const b = new ScriptedBody('pilgrim-red', new Group(), { load: () => Promise.resolve(r) });
    await Promise.resolve();
    b.play('stand', true, 1, 2.4);
    expect(asked).toEqual([['stand', true, 1, 2.4], ['idle', false, 1, undefined]]);
  });

  it('no file: the marker for a missing model stands in, and is kept turning', async () => {
    const b = new ScriptedBody('pilgrim-red', new Group(), { load: () => Promise.resolve(null) });
    await Promise.resolve();
    expect(b.root.children.length).toBe(1);
    b.play('running');
    b.update(0.1);
    expect((b.root.children[0] as unknown as { parent: unknown }).parent).toBe(b.root);
  });

  it('taken away: out of its group; a file that arrives afterwards is not put anywhere', async () => {
    const parent = new Group();
    const { r } = rig();
    const file = later<BodyRig | null>();
    const b = new ScriptedBody('pilgrim-red', parent, { load: () => file.p });
    b.dispose();
    expect(parent.children.length).toBe(0);
    await file.arrive(r);
    expect(r.root.parent).toBeNull();
    expect(b.root.children.length).toBe(0);
    // (Asked of after it is gone: nothing happens.)
    b.play('running');
    b.update(0.1);
    expect(r.ticks).toBe(0);
  });

  it('goes the infected\'s green as it goes to text (a typo\'s tint): his own colours while he is whole, all the tint when he is all text', async () => {
    const { r, material } = rig();
    const own = material.color.getHex();
    const b = new ScriptedBody('pilgrim-red', new Group(), { load: () => Promise.resolve(r), glow: 0.85, tint: 0xa0ff8c });
    await Promise.resolve();
    expect(material.color.getHex()).toBe(own);
    b.glow(1);
    expect(material.color.getHex()).toBe(0xa0ff8c);
    expect(material.emissive.getHex()).toBe(0xa0ff8c);
    expect(material.emissiveIntensity).toBeCloseTo(0.85, 9);
    b.glow(0);
    expect(material.color.getHex()).toBe(own);
  });

  // The review of 2026-12-27: only what took the glow took the tint (a mapped material, and only with a glow asked),
  // while the typo who takes his place is tinted on every material: a part left its own colour turned green in a frame.
  it('every part of him goes green, whether it glows or not: with no glow asked, and a material with no map', async () => {
    const { r, material } = rig();
    material.map = null;
    const own = material.color.getHex();
    const b = new ScriptedBody('pilgrim-red', new Group(), { load: () => Promise.resolve(r), tint: 0xa0ff8c });
    await Promise.resolve();
    b.glow(1);
    expect(material.color.getHex()).toBe(0xa0ff8c);
    b.glow(0);
    expect(material.color.getHex()).toBe(own);
  });

  it('takes a typo\'s own light as it goes to text, so the text of him reads beside the typos; none while he is whole', async () => {
    const { r, material } = rig();
    const b = new ScriptedBody('pilgrim-red', new Group(), { load: () => Promise.resolve(r), glow: 0.55 });
    b.glow(0.5);
    await Promise.resolve();
    // Lit through his own colours (the texture), from the file's faint light to a typo's.
    expect(material.emissiveMap).toBe(material.map);
    expect(material.needsUpdate).toBe(true);
    expect(material.emissiveIntensity).toBeCloseTo(0.42 + (0.55 - 0.42) * glowShare(0.5), 9);
    b.glow(1);
    expect(material.emissiveIntensity).toBeCloseTo(0.55, 9);
    expect(material.emissive.getHex()).toBe(0xffffff);
    b.glow(0);
    expect(material.emissiveIntensity).toBeCloseTo(0.42, 9);
    expect(material.emissive.getHex()).toBe(0x16224e);
    expect(glowShare(0)).toBe(0);
    expect(glowShare(1)).toBe(1);
    expect(glowShare(0.25)).toBeGreaterThan(0.25);
    expect(glowShare(7)).toBe(1);
  });

  it('with no light asked for, his materials are left as the file has them', async () => {
    const { r, material } = rig();
    const b = new ScriptedBody('pilgrim-red', new Group(), { load: () => Promise.resolve(r) });
    await Promise.resolve();
    b.glow(1);
    expect(material.emissiveMap).toBeNull();
    expect(material.emissiveIntensity).toBe(0.42);
  });
});
