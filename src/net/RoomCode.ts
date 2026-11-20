/**
 * Room codes: five letters a friend can read out loud. The host's PeerJS id is derived from the code, so joining is
 * just connecting to `cobalt-reverie-<CODE>`. No digits and no look-alikes (O/0, I/1/L), so nothing is misheard.
 */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 5;
const PREFIX = 'cobalt-reverie-';

export function makeCode(rnd: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_ALPHABET[Math.floor(rnd() * CODE_ALPHABET.length) % CODE_ALPHABET.length];
  return s;
}

/** What someone typed, cleaned up: upper case, without spaces or dashes; null if it can't be a code. */
export function normalizeCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s\-_.]/g, '');
  if (s.length !== CODE_LENGTH) return null;
  for (const ch of s) if (!CODE_ALPHABET.includes(ch)) return null;
  return s;
}

export const peerIdFor = (code: string): string => PREFIX + code;

export function codeFromPeerId(id: string): string | null {
  return id.startsWith(PREFIX) ? normalizeCode(id.slice(PREFIX.length)) : null;
}

/** `?room=ABCDE` in a page's query string. */
export function codeFromSearch(search: string): string | null {
  const v = new URLSearchParams(search).get('room');
  return v ? normalizeCode(v) : null;
}

/** The page link with the room in its query (any hash dropped). */
export function inviteUrl(page: string, code: string): string {
  const u = new URL(page);
  u.hash = '';
  u.searchParams.set('room', code);
  return u.toString();
}

/** A code typed or pasted: the code itself, or the room out of a whole invite link. */
export function codeFromText(input: string): string | null {
  const t = input.trim();
  const q = t.match(/[?&]room=([^&#\s]+)/i);
  if (!q) return normalizeCode(t);
  try { return normalizeCode(decodeURIComponent(q[1])); } catch { return null; }
}
