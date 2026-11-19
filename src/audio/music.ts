/**
 * Licensed music slots: a song is a file in src/assets/music/licensed/ named after its slot, in any common format
 * (`title-intro.mp3`, `kingdom.m4a`, ...), and only a track licensed for use in the game, listed in that folder's
 * LICENSES.md (scripts/music-audit.mjs fails the build otherwise). Files directly in src/assets/music/ are not
 * bundled. A slot with no file stays silent (the kingdom falls back to the Score's own song). The files are
 * git-ignored: see src/assets/music/README.md.
 */
export type MusicSlot = 'title-intro' | 'title-loop' | 'kingdom';

/**
 * Each place's music (the sound overhaul of 2026-11-19): `<song>.m4a` in the same folder, and further takes of the
 * same place as `<song>-2`, `<song>-3`... played in turn (Score/FileMusic); a song with no file keeps the Score's own
 * synthesised one.
 */
export type TrackSlot = string;

const FILES = import.meta.glob('../assets/music/licensed/*.{mp3,m4a,aac,ogg,opus,wav,flac,webm}', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');

/** The URL of the slot's file (a MusicSlot or a song's take, see trackSlots), or null when there is none. */
export function musicUrl(slot: MusicSlot | TrackSlot): string | null {
  for (const [path, url] of Object.entries(FILES)) if (nameOf(path) === slot) return url;
  return null;
}

/** A song's takes among the files `names` (the licensed folder's, by default): `song`, then `song-1`, `song-2`... */
export function trackSlots(song: string, names: readonly string[] = Object.keys(FILES).map(nameOf)): TrackSlot[] {
  const take = (n: string): number => (n === song ? 0 : n.startsWith(`${song}-`) && /^\d+$/.test(n.slice(song.length + 1)) ? Number(n.slice(song.length + 1)) : -1);
  return [...new Set(names)].filter((n) => take(n) >= 0).sort((a, b) => take(a) - take(b));
}

/** Below this a sample counts as silence (about -56 dB). */
const SILENCE = 0.0015;

/**
 * Where the sound starts and ends (sample indices, end exclusive), ignoring the near-silence a ripped track carries
 * at either end: trimmed, an intro runs straight into its loop and a loop repeats with no gap.
 */
export function trimSilence(channels: ReadonlyArray<Float32Array>, threshold = SILENCE): { start: number; end: number } {
  const len = channels[0]?.length ?? 0;
  const loud = (i: number) => channels.some((c) => Math.abs(c[i]) > threshold);
  let start = 0;
  while (start < len && !loud(start)) start++;
  let end = len;
  while (end > start && !loud(end - 1)) end--;
  // An all-silent track keeps its full length rather than vanishing.
  return start >= end ? { start: 0, end: len } : { start, end };
}
