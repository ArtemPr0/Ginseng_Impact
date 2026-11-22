import { Quaternion, type Object3D, type Vector3 } from 'three';

/**
 * Bends laid over a clip, frame by frame (Sir Bonesworth slumped on his throne without his crown, the playtest of
 * 2026-11-22). three's mixer only rewrites a bone whose track value changed, so on a still pose last frame's bend is
 * still in the bone: each bone remembers what it was given and what the clip had left, and a bone the clip did not
 * touch since gets the clip's pose back before it is bent again (the gotcha in the verify skill).
 */
export class BoneBend {
  private readonly held = new Map<Object3D, { clip: Quaternion; bent: Quaternion }>();
  private readonly q = new Quaternion();
  private readonly p = new Quaternion();
  private readonly r = new Quaternion();

  /** Turns `bone` by `angle` (once a frame) about the world `axis` (unit), around its own pivot, on top of the clip's pose. */
  bend(bone: Object3D, axis: Vector3, angle: number): void {
    let h = this.held.get(bone);
    if (!h) { h = { clip: new Quaternion(), bent: new Quaternion() }; this.held.set(bone, h); }
    // (Still last frame's bend: the clip left it alone, so its pose is what it was then.)
    if (!bone.quaternion.equals(h.bent)) h.clip.copy(bone.quaternion);
    // local' = parentWorld⁻¹ · R · parentWorld · local
    if (bone.parent) bone.parent.getWorldQuaternion(this.p); else this.p.identity();
    this.q.setFromAxisAngle(axis, angle);
    this.r.copy(this.p).invert().multiply(this.q).multiply(this.p);
    bone.quaternion.copy(this.r.multiply(h.clip));
    h.bent.copy(bone.quaternion);
  }

  /** Puts every bent bone back as the clip left it, and forgets them. */
  release(): void {
    for (const [bone, h] of this.held) if (bone.quaternion.equals(h.bent)) bone.quaternion.copy(h.clip);
    this.held.clear();
  }
}

const found = new WeakMap<Object3D, Map<string, Object3D>>();

/**
 * The first node under `body` whose name matches, remembered once found; a miss is not remembered, so a body whose
 * model is still loading is searched again next time (the crown on the risen keeper hung over his feet because the
 * first, empty search was kept: the playtest of 2026-11-22).
 */
export function boneIn(body: Object3D, pattern: RegExp): Object3D | null {
  const key = pattern.source + '/' + pattern.flags;
  const seen = found.get(body)?.get(key);
  if (seen) return seen;
  let hit: Object3D | null = null;
  body.traverse((o) => { if (!hit && pattern.test(o.name)) hit = o; });
  if (hit) { let m = found.get(body); if (!m) { m = new Map(); found.set(body, m); } m.set(key, hit); }
  return hit;
}
