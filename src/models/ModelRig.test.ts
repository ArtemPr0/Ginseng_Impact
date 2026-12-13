import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnimationClip, Bone, Group, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';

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

import { loadModel, ModelRig } from './ModelRig';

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
