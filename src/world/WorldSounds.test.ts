import { describe, expect, it } from 'vitest';
import { fallSound, fireSound, FOUNTAIN_SOUND, STREAM_SOUND } from '../audio/Emitters';

/** How far and how loud the world's sources are heard (the sound overhaul of 2026-11-19). */
describe('the world\'s sound sources', () => {
  it('a torch or a campfire crackles; a candle flame is silent', () => {
    expect(fireSound(0.4)).not.toBeNull();
    expect(fireSound(1.5)).not.toBeNull();
    expect(fireSound(0.12)).toBeNull();
  });
  it('a bigger fire is heard further and louder, never past full level', () => {
    const torch = fireSound(0.4)!, camp = fireSound(1.5)!;
    expect(camp.r).toBeGreaterThan(torch.r);
    expect(camp.gain).toBeGreaterThan(torch.gain);
    expect(camp.gain).toBeLessThanOrEqual(1);
  });
  it('a taller waterfall is heard further; a fountain and the stream are heard close by', () => {
    expect(fallSound(30).r).toBeGreaterThan(fallSound(8).r);
    expect(fallSound(30).gain).toBeLessThanOrEqual(1);
    expect(FOUNTAIN_SOUND.r).toBeLessThan(fallSound(8).r);
    expect(STREAM_SOUND.r).toBeLessThan(fallSound(8).r);
  });
});
