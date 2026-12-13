import type { Object3D } from 'three';

/**
 * Hides (or shows) a thing in the island's world for good, not just this frame: World.showZone sets every island child's
 * `visible` again when the hero comes back from a realm, and keeps hidden only what carries `userData.hidden` (an
 * opened chest, a stand-in under its model, Croak in the sack).
 */
export function setHidden(o: Object3D, hidden: boolean): void {
  o.visible = !hidden;
  if (hidden) o.userData.hidden = true;
  else delete o.userData.hidden;
}

/** Whether a child of the world's group shows while the hero is `here` (a realm's id, or null on the island). */
export function zoneShows(child: Object3D, here: string | null): boolean {
  const realm = child.name.startsWith('realm:') ? child.name.slice(6) : null;
  if (realm !== null) return realm === here;
  if (child.userData.hidden) return false;
  // (The island's own, and the realms named in `alsoIn`: the grass shared with the realms that grow it.)
  return here === null || ((child.userData.alsoIn as readonly string[] | undefined)?.includes(here) ?? false);
}
