import { describe, expect, it } from 'vitest';
import { pickVariant, SampleBank, variation } from './SampleBank';

describe('SampleBank (recorded CC0 sounds, picked and varied)', () => {
  it('never the same variant twice running, when there is a choice', () => {
    let last = -1;
    for (let i = 0; i < 200; i++) {
      const v = pickVariant(5, last);
      expect(v).not.toBe(last);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(5);
      last = v;
    }
    expect(pickVariant(1, 0)).toBe(0);
  });
  it('each play a little different: pitch within ±6 %, gain within ±2 dB', () => {
    for (let i = 0; i < 200; i++) {
      const { rate, gain } = variation();
      expect(rate).toBeGreaterThanOrEqual(0.94);
      expect(rate).toBeLessThanOrEqual(1.06);
      expect(gain).toBeGreaterThanOrEqual(10 ** (-2 / 20) - 1e-9);
      expect(gain).toBeLessThanOrEqual(10 ** (2 / 20) + 1e-9);
    }
  });
  it('urls from the manifest; an unknown category plays nothing', () => {
    const bank = new SampleBank(null, { 'hit-flesh': ['a.m4a', 'b.m4a'] }, 'audio/sfx/');
    expect(bank.urls('hit-flesh')).toEqual(['audio/sfx/hit-flesh/a.m4a', 'audio/sfx/hit-flesh/b.m4a']);
    expect(bank.urls('nope')).toEqual([]);
    expect(bank.play('hit-flesh')).toBe(false);
  });
});

describe('SampleBank.loop (v12: a recorded loop under a lasting spell)', () => {
  it('fades in over a second, holds, fades out by the end', async () => {
    const { loopEnvelope } = await import('./SampleBank');
    const e = loopEnvelope(6, 0.8);
    expect(e[0]).toEqual([0, 0]);
    expect(e.find(([t]) => t === 1)?.[1]).toBeCloseTo(0.8);
    expect(e[e.length - 1]).toEqual([6, 0]);
    for (let i = 1; i < e.length; i++) expect(e[i][0]).toBeGreaterThan(e[i - 1][0]);
    const short = loopEnvelope(1.2, 1);
    expect(short[short.length - 1][0]).toBe(1.2);
    for (let i = 1; i < short.length; i++) expect(short[i][0]).toBeGreaterThan(short[i - 1][0]);
  });
  it('without audio it plays nothing', () => {
    expect(new SampleBank(null, { 'fire-loop': ['f.m4a'] }).loop('fire-loop', 5)).toBe(false);
  });
});

describe('SampleBank.bed (a place\'s recorded air, looped without end)', () => {
  it('is null with no audio or no takes, and evicting an unknown category is harmless', () => {
    const bank = new SampleBank(null, { 'amb-frost': ['a.m4a', 'b.m4a'] }, 'audio/sfx/');
    expect(bank.bed('amb-frost')).toBeNull();
    expect(bank.bed('nope')).toBeNull();
    expect(() => bank.evict('nope')).not.toThrow();
  });
});
