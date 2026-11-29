import { Object3D, Quaternion, SkinnedMesh, Vector3, type Bone } from 'three';
import { crownPose, skullTopAlong } from '../world/Crown';

/**
 * The lost crown on a rigged head (the playtest of 2026-11-28: "align the crown to sit well on the heads"). The skull's
 * real top is measured once per model from the vertices skinned to its head bone (Mixamo's HeadTop_End floats over a
 * skull), and the crown follows the head's axis, so it bows and nods with it instead of hanging level over it.
 */
// (No head yet is not kept: an enemy's model loads a moment after it spawns, the playtest of 2026-11-22.)
const fits = new WeakMap<Object3D, { head: Bone; top: Bone | null; d: number }>();
const Y = new Vector3(0, 1, 0);
const headAt = new Vector3();
const topAt = new Vector3();
const axis = new Vector3();
const v = new Vector3();
const q = new Quaternion();
const spinQ = new Quaternion();
const tiltQ = new Quaternion();

function findBone(model: Object3D, re: RegExp): Bone | null {
  let found: Bone | null = null;
  model.traverse((o) => { if (!found && (o as Bone).isBone && re.test(o.name)) found = o as Bone; });
  return found;
}

/** The head joint's world position and the head's up axis (head → HeadTop_End, else the bone's own +y). */
function headFrame(head: Bone, top: Bone | null): void {
  head.getWorldPosition(headAt);
  if (top) { top.getWorldPosition(topAt); axis.subVectors(topAt, headAt); }
  if (!top || axis.lengthSq() < 1e-8) axis.copy(Y).applyQuaternion(head.getWorldQuaternion(q));
  axis.normalize();
}

/**
 * How far the skull reaches over the head joint along the head's axis (m, world), from its head-skinned vertices; null
 * when that is no skull's size (the skin not posed yet, its first frame: points hundreds of metres out), to try again.
 */
function measureTop(model: Object3D, head: Bone, top: Bone | null): number | null {
  const pts: number[][] = [];
  headFrame(head, top);
  const hx = headAt.x, hy = headAt.y, hz = headAt.z;
  const reach = (top ? topAt.distanceTo(headAt) : 0.2) * 3 + 0.3;
  model.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isSkinnedMesh || !m.skeleton) return;
    const hi = m.skeleton.bones.indexOf(head);
    if (hi < 0) return;
    // (The skinned positions come from the bone matrices: brought up to this pose first.)
    m.skeleton.update();
    const si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight');
    if (!si || !sw) return;
    for (let i = 0; i < si.count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k);
      if (w < 0.5) continue;
      m.getVertexPosition(i, v);
      m.localToWorld(v);
      if (Math.hypot(v.x - hx, v.y - hy, v.z - hz) < reach) pts.push([v.x, v.y, v.z]);
    }
  });
  if (pts.length < 20) return null;
  const d = skullTopAlong(pts, [hx, hy, hz], [axis.x, axis.y, axis.z]);
  return d > 0.03 && d < reach ? d : null;
}

/**
 * Seats `crown` (positioned in world space: its parent must have no transform of its own) on `model`'s head, spun
 * `spin` about its up with a slight `tilt`, its up `follow` of the way from world up to the head's axis. False when the model has no head bone (Orlan: his hat).
 */
export function fitCrown(model: Object3D, crown: Object3D, spin = 0, tilt = 0.06, follow = 0.5): boolean {
  let f = fits.get(model);
  if (f === undefined) {
    const head = findBone(model, /head$/i);
    const top = findBone(model, /headtop_end$/i);
    if (!head) return false;
    model.updateWorldMatrix(true, true);
    const d = measureTop(model, head, top);
    // (Not measurable yet: the end bone for now, measured again next frame.)
    if (d === null) f = { head, top, d: top ? topAt.distanceTo(headAt) : 0.2 };
    else { f = { head, top, d }; fits.set(model, f); }
  }
  const { head, top, d } = f;
  head.updateWorldMatrix(true, false);
  top?.updateWorldMatrix(false, false);
  headFrame(head, top);
  const p = crownPose([headAt.x, headAt.y, headAt.z], [axis.x, axis.y, axis.z], d);
  crown.position.set(p.pos[0], p.pos[1], p.pos[2]);
  // (Tilting all the way with a bowed skull it showed its inside to the camera like a halo: half the head's tilt.)
  v.copy(Y).lerp(axis, follow).normalize();
  q.setFromUnitVectors(Y, v);
  spinQ.setFromAxisAngle(Y, spin);
  tiltQ.setFromAxisAngle(v.set(1, 0, 0.6).normalize(), tilt);
  crown.quaternion.copy(q).multiply(spinQ).multiply(tiltQ);
  return true;
}
