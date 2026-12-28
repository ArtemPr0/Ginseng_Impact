import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnimationClip, Bone, Group, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';

/** A fake GLB per file: a Hips bone, and the clips named by the file (bodies get Walking + Idle, emotes their own). */
function fakeGltf(file: string): { scene: Group; animations: AnimationClip[] } {
  const scene = new Group();
  const hips = new Bone();
  hips.name = 'Hips';
  const spine = new Bone();
  spine.name = 'Spine';
  hips.add(spine);
  scene.add(hips);
  // The hips turn 90 degrees about y over the clip (a fighting clip's body twist).
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
  const track = () => new QuaternionKeyframeTrack('Hips.quaternion', [0, 1], [0, 0, 0, 1, turn.x, turn.y, turn.z, turn.w]);
  const names = file.startsWith('npc-') ? ['emote'] : ['Walking', 'Idle', 'Attack'];
  return { scene, animations: names.map((n) => new AnimationClip(n, 1, [track()])) };
}

vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class { parseAsync(buf: ArrayBuffer) { return Promise.resolve(fakeGltf(new TextDecoder().decode(buf))); } },
}));

// Body files answer at once; the shared emote files wait for `release` (they arrive after the rig is built).
let release: () => void = () => {};
const gate = new Promise<void>((r) => { release = r; });
vi.stubGlobal('fetch', (url: string) => {
  const file = url.slice(url.lastIndexOf('/') + 1);
  const answer = { ok: true, headers: { get: () => 'model/gltf-binary' }, arrayBuffer: async () => new TextEncoder().encode(file).buffer };
  return file.startsWith('npc-') ? gate.then(() => answer) : Promise.resolve(answer);
});

import { layerWeight, loadModel, ModelRig, stillClip } from './ModelRig';

const flush = () => new Promise((r) => setTimeout(r, 0));
afterEach(() => { release(); });

describe('ModelRig', () => {
  it('a rig asked for an emote before the shared clips arrived still cheers once they land (no cached miss)', async () => {
    const gltf = await loadModel('skeleton-wizard');
    expect(gltf).not.toBeNull();
    const rig = new ModelRig('skeleton-wizard', gltf!);
    expect(rig.has('cheer')).toBe(false);
    release();
    await flush(); await flush(); await flush();
    expect(rig.has('cheer')).toBe(true);
  });

  it('faceForward on one id does not edit the clips another id shares from the same file', async () => {
    const gltf = await loadModel('skeleton-wizard');
    const attack = (rig: ModelRig) => (rig as unknown as { actions: Map<string, { getClip(): AnimationClip }> }).actions.get('attack')!.getClip();
    const plain = new ModelRig('skeleton-wizard', gltf!);
    const before = Array.from(attack(plain).tracks[0].values);
    // diamond-wizard wears skeleton-wizard.glb with faceForward 0.5.
    const faced = new ModelRig('diamond-wizard', (await loadModel('diamond-wizard'))!);
    expect(Array.from(attack(plain).tracks[0].values)).toEqual(before);
    expect(Array.from(attack(faced).tracks[0].values)).not.toEqual(before);
    // A second faced rig gets the same (single) correction, not a second one on top.
    const again = new ModelRig('diamond-wizard', (await loadModel('diamond-wizard'))!);
    expect(Array.from(attack(again).tracks[0].values)).toEqual(Array.from(attack(faced).tracks[0].values));
  });
});

describe('stillClip (a held pose for some of the bones)', () => {
  const q = (axis: [number, number, number], angle: number) => new Quaternion().setFromAxisAngle(new Vector3(...axis), angle);
  const turn = (name: string, axis: [number, number, number]) => { const b = q(axis, Math.PI / 2); return new QuaternionKeyframeTrack(`${name}.quaternion`, [0, 1], [0, 0, 0, 1, b.x, b.y, b.z, b.w]); };
  const clip = new AnimationClip('fall', 1, [
    new VectorKeyframeTrack('mixamorigHips.position', [0, 1], [0, 1, 0, 0, 2, 0]),
    turn('mixamorigHips', [0, 1, 0]),
    turn('mixamorigLeftUpLeg', [1, 0, 0]),
    turn('mixamorigLeftLeg', [1, 0, 0]),
    turn('mixamorigSpine', [1, 0, 0]),
    turn('mixamorigLeftArm', [0, 0, 1]),
    new VectorKeyframeTrack('mixamorigHips.scale', [0, 1], [1, 1, 1, 2, 2, 2]),
  ]);

  it('keeps only the bones asked for: their turns and where they sit, never their scale', () => {
    const still = stillClip(clip, /hips|leg/i, 0, 'stand');
    expect(still.name).toBe('stand');
    expect(still.tracks.map((t) => t.name).sort()).toEqual(['mixamorigHips.position', 'mixamorigHips.quaternion', 'mixamorigLeftLeg.quaternion', 'mixamorigLeftUpLeg.quaternion']);
  });

  it('holds each of them where the clip has it at that moment: one key, so it never moves', () => {
    const half = stillClip(clip, /hips|leg/i, 0.5, 'half');
    const by = (name: string) => half.tracks.find((t) => t.name === name)!;
    for (const t of half.tracks) expect(Array.from(t.times)).toEqual([0]);
    const pos = Array.from(by('mixamorigHips.position').values);
    expect(pos[0]).toBeCloseTo(0); expect(pos[1]).toBeCloseTo(1.5); expect(pos[2]).toBeCloseTo(0);
    const want = q([0, 1, 0], Math.PI / 4), got = Array.from(by('mixamorigHips.quaternion').values);
    expect(got[1]).toBeCloseTo(want.y, 4); expect(got[3]).toBeCloseTo(want.w, 4);
    // The first frame is the clip's start, the last its end.
    expect(Array.from(stillClip(clip, /hips/i, 0, 'a').tracks.find((t) => t.name.endsWith('position'))!.values)[1]).toBeCloseTo(1);
    expect(Array.from(stillClip(clip, /hips/i, 1, 'b').tracks.find((t) => t.name.endsWith('position'))!.values)[1]).toBeCloseTo(2);
  });

  it('leaves the clip it was cut from as it was', () => {
    const before = clip.tracks.map((t) => [t.name, Array.from(t.times), Array.from(t.values)]);
    stillClip(clip, /hips|leg/i, 0.3, 'x');
    expect(clip.tracks.map((t) => [t.name, Array.from(t.times), Array.from(t.values)])).toEqual(before);
  });
});

describe('layerWeight (how hard a layer pulls against the clip under it)', () => {
  it('gives the layer the share asked for of its bones, against a base clip weighing 1', () => {
    const share = (w: number) => w / (1 + w);
    expect(layerWeight(0, 30)).toBe(0);
    for (const s of [0.1, 0.25, 0.5, 0.75, 0.9]) expect(share(layerWeight(s, 30))).toBeCloseTo(s, 5);
  });

  it('never passes its cap (all but the whole of them), and only grows with the share', () => {
    expect(layerWeight(1, 30)).toBe(30);
    expect(layerWeight(0.999, 30)).toBe(30);
    let last = -1;
    for (let s = 0; s <= 1.0001; s += 0.05) { const w = layerWeight(s, 30); expect(w).toBeGreaterThanOrEqual(last); last = w; }
  });
});

// Where a clip's blow lands, by its name (the wind-up of a move is fitted to it: ModelRig.playStrike).
describe('strikeFraction', () => {
  it('a kick lands as the leg straightens, later than a swing; a swing, a slam and a throw are where they were', async () => {
    const { strikeFraction } = await import('./ModelRig');
    expect(strikeFraction('kick')).toBeGreaterThan(0.4);
    expect(strikeFraction('kick')).toBeLessThan(0.55);
    expect(strikeFraction('Attack')).toBeCloseTo(0.38, 5);
    expect(strikeFraction('charged_ground_slam')).toBeCloseTo(0.6, 5);
    expect(strikeFraction('over_shoulder_throw')).toBeCloseTo(0.78, 5);
    expect(strikeFraction('walking')).toBeCloseTo(0.4, 5);
  });
});
