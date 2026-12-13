import type { BufferGeometry, Material, Mesh, Object3D, SkinnedMesh, Sprite } from 'three';

/** Geometries and materials that belong to a cached model file, worn by every copy of it (see keepOnDispose). */
const fileOwned = new WeakSet<object>();

/**
 * Marks geometries and materials as the cached file's, never freed with one copy: a ModelRig without its own
 * material copies wears the file's (a thrown cup, a memory-stage actor), and every rig shares the file's geometry.
 * By identity, so a copy that swaps in its own material later still has that one freed.
 */
export function keepOnDispose(...things: Array<BufferGeometry | Material | Material[] | null | undefined>): void {
  for (const t of things) {
    if (!t) continue;
    if (Array.isArray(t)) for (const m of t) fileOwned.add(m);
    else fileOwned.add(t);
  }
}

/**
 * Frees what a throwaway effect allocated on the GPU (its geometries and materials; textures are shared and kept).
 * Sprites share one geometry inside three.js, so only their materials go. `keepGeometry` for clones that share
 * their geometry with a cached model (enemy bodies, thrown Meshy props). Meshes flagged `userData.shared` are kept,
 * and so is anything marked with keepOnDispose. A mesh flagged `userData.ownGeometry` was built for this copy alone
 * (Gerald's tentacles, skinned in code): its geometry goes even with `keepGeometry`. A skinned mesh's skeleton is
 * this copy's own (SkeletonUtils clones it, TentacleArm builds it), so its bone texture goes with it.
 */
export function disposeObject(root: Object3D, keepGeometry = false): void {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh && !(o as Sprite).isSprite && !(o as { isPoints?: boolean }).isPoints) return;
    // (Pieces built once and shared by every copy, like the currency coin: never freed with one copy.)
    if (o.userData.shared) return;
    const geo = m.geometry;
    if ((!keepGeometry || o.userData.ownGeometry) && !(o as Sprite).isSprite && geo && !fileOwned.has(geo)) geo.dispose();
    if ((o as SkinnedMesh).isSkinnedMesh) (o as SkinnedMesh).skeleton?.dispose();
    const mat = m.material as Material | Material[] | undefined;
    if (Array.isArray(mat)) { for (const x of mat) if (!fileOwned.has(x)) x.dispose(); }
    else if (mat && !fileOwned.has(mat)) mat.dispose();
  });
}
