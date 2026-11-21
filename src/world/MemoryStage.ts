import { Group, HemisphereLight, PointLight, type Scene } from 'three';
import type { Actor } from '../data/memories';
import { MODELS } from '../data/models';
import { loadModel, ModelRig } from '../models/ModelRig';
import { memoryFloor } from '../render/MemoryFloor';

/**
 * Where the flashbacks are played (v15, "Who We Were"): an empty patch of the night far from everything, its floor a
 * disc of violet light (render/MemoryFloor.ts), where a memory's actors (models from data/models.ts, animated) are
 * set out for the scene and cleared after. Its own lights show only while a flashback plays.
 */
export const STAGE = { x: -1000, y: 0, z: 3400 } as const;

export class MemoryStage {
  readonly group = new Group();
  private readonly cast = new Group();
  private rigs: ModelRig[] = [];
  /** Bumped by each `stage`, so a slow load for an earlier scene never lands in a later one. */
  private token = 0;

  constructor(scene: Scene) {
    const floor = memoryFloor(16);
    floor.position.set(STAGE.x, STAGE.y + 0.02, STAGE.z);
    const sky = new HemisphereLight(0xb8a0ff, 0x1a1040, 1.6);
    const key = new PointLight(0xe0c8ff, 40, 30, 1.4);
    key.position.set(STAGE.x + 3, STAGE.y + 7, STAGE.z + 6);
    this.group.add(floor, sky, key, this.cast);
    this.group.visible = false;
    scene.add(this.group);
  }

  /** Sets out a scene's actors (resolves once every model that exists is in place). */
  async stage(actors: readonly Actor[]): Promise<void> {
    this.clear();
    const token = ++this.token;
    this.group.visible = true;
    const loaded = await Promise.all(actors.map((a) => loadModel(a.model)));
    if (token !== this.token) return;
    actors.forEach((a, i) => {
      const gltf = loaded[i];
      if (!gltf) return;
      const rig = new ModelRig(a.model, gltf);
      const holder = new Group();
      holder.scale.setScalar(a.height ? a.height / MODELS[a.model].height : 1);
      holder.add(rig.root);
      holder.position.set(STAGE.x + a.x, STAGE.y + (a.y ?? 0), STAGE.z + a.z);
      holder.rotation.y = a.yaw;
      if (a.clip) rig.play(a.clip);
      this.cast.add(holder);
      this.rigs.push(rig);
    });
  }

  update(dt: number): void {
    for (const r of this.rigs) r.update(dt);
  }

  /** Clears the actors and hides the stage. */
  clear(): void {
    this.token++;
    this.cast.clear();
    this.rigs = [];
    this.group.visible = false;
  }
}
