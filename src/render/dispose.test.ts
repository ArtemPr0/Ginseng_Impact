import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { disposeObject } from './dispose';
import { TentacleArm } from './TentacleArm';
import { ModelRig } from '../models/ModelRig';

const cupGltf = (mat: MeshStandardMaterial): GLTF => {
  const scene = new Group();
  scene.add(new Mesh(new BoxGeometry(0.2, 0.3, 0.2), mat));
  return { scene, animations: [] } as unknown as GLTF;
};

describe('disposeObject', () => {
  it("frees a Gerald tentacle's own geometry and bone texture even when the body keeps its (shared) geometry", () => {
    const shared = new MeshStandardMaterial();
    const arm = new TentacleArm(new CylinderGeometry(0.2, 0.1, 2, 6, 8), shared, 4, 3);
    const body = new Group();
    body.add(arm.object);
    const geo = vi.spyOn(arm.mesh.geometry, 'dispose');
    const bones = vi.spyOn(arm.mesh.skeleton, 'dispose');
    const mat = vi.spyOn(shared, 'dispose');
    disposeObject(body, true);
    expect(geo).toHaveBeenCalled();
    expect(bones).toHaveBeenCalled();
    // (Its material is the Meshy file's, worn by every arm: not this one's to free.)
    expect(mat).not.toHaveBeenCalled();
  });

  it("a rig that wears the file's own material (a thrown cup, a memory-stage actor) leaves it to the other copies", () => {
    const fileMat = new MeshStandardMaterial();
    const gltf = cupGltf(fileMat);
    const a = new ModelRig('lean-cup', gltf);
    const b = new ModelRig('lean-cup', gltf);
    const disposed = vi.fn();
    for (const m of [...a.materials, ...b.materials]) m.addEventListener('dispose', disposed);
    disposeObject(a.root, true);
    expect(disposed).not.toHaveBeenCalled();
    expect(b.materials[0]).toBe(a.materials[0]);
  });

  it('a rig with its own material copies frees them', () => {
    const rig = new ModelRig('lean-cup', cupGltf(new MeshStandardMaterial()), { cloneMaterials: true });
    const disposed = vi.fn();
    rig.materials[0].addEventListener('dispose', disposed);
    disposeObject(rig.root, true);
    expect(disposed).toHaveBeenCalled();
  });
});
