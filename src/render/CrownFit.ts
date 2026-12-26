import { Object3D, Quaternion, SkinnedMesh, Vector3, type Bone } from 'three';
import { CROWN, crownPose, skullTopAlong } from '../world/Crown';

/**
 * The lost crown on a rigged head (the playtest of 2026-11-28: "align the crown to sit well on the heads"). The skull's
 * real top is measured once per model from the vertices skinned to its head bone (Mixamo's HeadTop_End floats over a
 * skull), and the crown follows the head's axis, so it bows and nods with it instead of hanging level over it.
 */
// `d` is the skull's height over the head joint in the head bone's own units (review 2026-11-29: kept in metres, a wearer
// scaled later wore it floating or sunk). Not measured yet, it is tried again every RETRY frames, at most TRIES times
// (review 2026-11-29: tried every frame, it skinned every vertex every frame). A model with no head bone is looked at again every RETRY frames.
interface Fit { head: Bone | null; top: Bone | null; d: number; measured: boolean; wait: number; tries: number }
const fits = new WeakMap<Object3D, Fit>();
const RETRY = 15;
const TRIES = 40;
const scl = new Vector3();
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

/** The head bone's world scale (along its up: wearers are scaled evenly but for squash and stretch). */
function headScale(head: Bone): number {
  return head.getWorldScale(scl).y || 1;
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
 * `spin` about its up with a slight `tilt`, its up `follow` of the way from world up to the head's axis, its rim `sink`
 * under the skull's top. False when the model has no head bone (Orlan: his hat).
 */
export function fitCrown(model: Object3D, crown: Object3D, spin = 0, tilt = 0.06, follow = 0.5, sink: number = CROWN.sink): boolean {
  let f = fits.get(model);
  if (f === undefined) {
    // (No head yet: an enemy's model loads a moment after it spawns, the playtest of 2026-11-22. Looked for again then.)
    f = { head: null, top: null, d: 0, measured: false, wait: 0, tries: 0 };
    fits.set(model, f);
  }
  if (!f.head) {
    // (Looked for every RETRY frames: Orlan has none (his hat), a loading model none yet.)
    if (--f.wait > 0) return false;
    f.wait = RETRY;
    f.head = findBone(model, /head$/i);
    if (!f.head) return false;
    f.top = findBone(model, /headtop_end$/i);
    f.wait = 0;
    model.updateWorldMatrix(true, true);
    headFrame(f.head, f.top);
    f.d = (f.top ? topAt.distanceTo(headAt) : 0.2) / headScale(f.head);
  }
  const head = f.head, top = f.top;
  head.updateWorldMatrix(true, false);
  top?.updateWorldMatrix(false, false);
  if (!f.measured && f.tries < TRIES && --f.wait <= 0) {
    f.tries++;
    f.wait = RETRY;
    model.updateWorldMatrix(true, true);
    const d = measureTop(model, head, top);
    if (d !== null) { f.d = d / headScale(head); f.measured = true; }
  }
  headFrame(head, top);
  const d = f.d * headScale(head);
  const p = crownPose([headAt.x, headAt.y, headAt.z], [axis.x, axis.y, axis.z], d, sink);
  crown.position.set(p.pos[0], p.pos[1], p.pos[2]);
  // (Tilting all the way with a bowed skull it showed its inside to the camera like a halo: half the head's tilt.)
  v.copy(Y).lerp(axis, follow).normalize();
  q.setFromUnitVectors(Y, v);
  spinQ.setFromAxisAngle(Y, spin);
  tiltQ.setFromAxisAngle(v.set(1, 0, 0.6).normalize(), tilt);
  crown.quaternion.copy(q).multiply(spinQ).multiply(tiltQ);
  return true;
}
