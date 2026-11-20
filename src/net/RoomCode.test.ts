import { describe, expect, it } from 'vitest';
import { CODE_ALPHABET, CODE_LENGTH, codeFromPeerId, codeFromSearch, inviteUrl, makeCode, normalizeCode, peerIdFor } from './RoomCode';

describe('room codes', () => {
  it('are 5 letters with no look-alikes (0/O, 1/I/L)', () => {
    expect(CODE_LENGTH).toBe(5);
    for (const bad of ['O', 'I', 'L', '0', '1']) expect(CODE_ALPHABET).not.toContain(bad);
    let s = 1;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 200; i++) {
      const c = makeCode(rnd);
      expect(c).toMatch(new RegExp(`^[${CODE_ALPHABET}]{5}$`));
    }
  });

  it('forgive what people type: lower case, spaces, dashes', () => {
    expect(normalizeCode(' ab-cde ')).toBe('ABCDE');
    expect(normalizeCode('abcd')).toBeNull();
    expect(normalizeCode('ABCDEF')).toBeNull();
    // Look-alikes the alphabet never uses are rejected, not guessed.
    expect(normalizeCode('ABCD0')).toBeNull();
  });

  it('map to the host\'s peer id and back', () => {
    expect(peerIdFor('ABCDE')).toBe('cobalt-reverie-ABCDE');
    expect(codeFromPeerId(peerIdFor('XYZQW'))).toBe('XYZQW');
    expect(codeFromPeerId('someone-else')).toBeNull();
  });

  it('ride in an invite link', () => {
    expect(codeFromSearch('?room=abcde')).toBe('ABCDE');
    expect(codeFromSearch('?at=1,2&room=QWERT')).toBe('QWERT');
    expect(codeFromSearch('?at=1,2')).toBeNull();
    const url = inviteUrl('https://artempr0.itch.io/cobalt-reverie?x=1#top', 'ABCDE');
    expect(url).toBe('https://artempr0.itch.io/cobalt-reverie?x=1&room=ABCDE');
  });
});
