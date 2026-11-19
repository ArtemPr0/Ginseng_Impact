import { describe, expect, it } from 'vitest';
import { REALMS } from '../data/world';
import { AIR } from './Ambience';

describe('AIR', () => {
  it('gives every place its own air, quiet under the music', () => {
    for (const id of ['island', ...REALMS.map((r) => r.id).filter((r) => r !== 'galaxy'), 'galaxy']) {
      expect(AIR[id], id).toBeDefined();
      expect(AIR[id].gain).toBeLessThanOrEqual(0.15);
    }
  });
});

describe('the air of each place is recorded (the sound overhaul of 2026-11-19)', () => {
  it('every place but the dream has a recorded bed, and its takes ship', async () => {
    const manifest = (await import('../../public/audio/sfx/manifest.json')).default as Record<string, string[]>;
    for (const id of ['island', 'frost', ...REALMS.map((r) => r.id).filter((r) => r !== 'dream')]) {
      const bed = AIR[id]?.bed;
      expect(bed, id).toBeTruthy();
      expect(manifest[bed!]?.length, `${id}: ${bed}`).toBeGreaterThan(0);
    }
  });

  it('plays the place\'s recorded bed once it has loaded (no synthesised hiss under it), and lets it go on leaving', async () => {
    const { Ambience } = await import('./Ambience');
    const beds: Array<{ cat: string; stopped: boolean }> = [];
    const evicted: string[] = [];
    let loaded = false;
    let noise = 0;
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
    const ctx = {
      currentTime: 1, sampleRate: 8000,
      createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
      createBufferSource: () => { noise++; return { buffer: null, loop: false, connect: (n: unknown) => n, start() {}, stop() {} }; },
      createBiquadFilter: () => ({ type: '', frequency: { value: 0 }, Q: { value: 0 }, connect: (n: unknown) => n }),
      createGain: () => ({ gain: param(), connect: (n: unknown) => n }),
    };
    const bank = {
      urls: (cat: string) => (cat.startsWith('amb-') ? [`${cat}/a.m4a`] : []),
      bed: (cat: string) => { if (!loaded) return null; const b = { cat, stopped: false }; beds.push(b); return { stop: () => { b.stopped = true; } }; },
      evict: (cat: string) => { evicted.push(cat); },
      play: () => true,
    };
    const audio = { context: ctx, musicInput: {}, samples: bank, toneAt: () => null, sample: () => true };
    const amb = new Ambience(audio as never);
    amb.zone('sunken', 0.016);
    expect(beds).toEqual([]);
    loaded = true;
    amb.zone('sunken', 0.016);
    expect(beds.map((b) => b.cat)).toEqual([AIR.sunken.bed]);
    amb.zone('sunken', 0.016);
    expect(beds).toHaveLength(1);
    expect(noise).toBe(0);
    amb.zone('island', 0.016);
    expect(beds[0].stopped).toBe(true);
    expect(evicted).toContain(AIR.sunken.bed);
    expect(beds.map((b) => b.cat)).toEqual([AIR.sunken.bed, AIR.island.bed]);
    amb.zone('dream', 0.016);
    expect(noise).toBe(1); // the dream keeps its synthesised air
  });
});
