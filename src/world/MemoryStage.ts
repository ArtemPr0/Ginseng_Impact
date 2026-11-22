import { Group, Vector3, type Object3D, type Scene } from 'three';
import { disposeObject } from '../render/dispose';
import type { Actor } from '../data/memories';
import { MODELS } from '../data/models';
import { loadModel, ModelRig } from '../models/ModelRig';
import { memoryFloor } from '../render/MemoryFloor';
import { boneIn } from '../models/BoneBend';
import { crownBase } from './Crown';

/**
 * Where the flashbacks are played (v15, "Who We Were"): an empty patch of the night far from everything, its floor a
 * disc of violet light (render/MemoryFloor.ts), where a memory's actors (models from data/models.ts, animated) are
 * set out for the scene and cleared after. It has no lights of its own (a light shown and hidden recompiles every
 * material): main.ts tints the scene's sky light violet while a flashback plays.
 */
export const STAGE = { x: -1000, y: 0, z: 3400 } as const;

export class MemoryStage {
  readonly group = new Group();
  private readonly cast = new Group();
  private rigs: ModelRig[] = [];
  /** Actors worn on another's head (the crown on Sir Aldric): the worn holder and the wearer's body. */
  private worn: Array<{ holder: Group; on: Object3D }> = [];
  private readonly top = new Vector3();
  /** Bumped by each `stage`, so a slow load for an earlier scene never lands in a later one. */
  private token = 0;

  constructor(scene: Scene) {
    const floor = memoryFloor(16);
    floor.position.set(STAGE.x, STAGE.y + 0.02, STAGE.z);
    this.group.add(floor, this.cast);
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
    const holders: Array<Group | null> = actors.map(() => null);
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
      holders[i] = holder;
    });
    actors.forEach((a, i) => {
      const on = a.onHead !== undefined ? holders[a.onHead] : null;
      if (on && holders[i]) this.worn.push({ holder: holders[i]!, on });
    });
  }

  update(dt: number): void {
    for (const r of this.rigs) r.update(dt);
    // A crown on a head follows the head (its top bone), its rim a little under the top.
    for (const w of this.worn) {
      const top = boneIn(w.on, /headtop_end$/i);
      if (!top) continue;
      top.getWorldPosition(this.top);
      w.holder.position.set(this.top.x, crownBase(this.top.y), this.top.z);
    }
  }

  /** Clears the actors and hides the stage. */
  clear(): void {
    this.token++;
    // (The actors' clones go with their materials; the cached models keep their geometry.)
    for (const holder of [...this.cast.children]) disposeObject(holder, true);
    this.cast.clear();
    this.rigs = [];
    this.worn = [];
    this.group.visible = false;
  }
}
