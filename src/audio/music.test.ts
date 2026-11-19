import { describe, expect, it } from 'vitest';
import { trimSilence } from './music';

describe('trimSilence', () => {
  it('drops the near-silence at both ends, across every channel', () => {
    const left = new Float32Array(100);
    const right = new Float32Array(100);
    left[10] = 0.5;
    right[80] = -0.2;
    left[90] = 0.001; // below the threshold: still silence
    expect(trimSilence([left, right])).toEqual({ start: 10, end: 81 });
  });

  it('keeps an all-silent track whole', () => {
    expect(trimSilence([new Float32Array(50)])).toEqual({ start: 0, end: 50 });
  });
});

describe('a place\'s tracks (the sound overhaul of 2026-11-19: licensed music for every world)', () => {
  it('are its slot file and its numbered takes, in order', async () => {
    const { trackSlots } = await import('./music');
    const names = ['island-2', 'kingdom', 'island', 'sunken', 'island-3', 'islands', 'title-loop'];
    expect(trackSlots('island', names)).toEqual(['island', 'island-2', 'island-3']);
    expect(trackSlots('sunken', names)).toEqual(['sunken']);
    expect(trackSlots('vale', names)).toEqual([]);
  });

  it('may start at a numbered take with no bare slot file', async () => {
    const { trackSlots } = await import('./music');
    expect(trackSlots('vale', ['vale-2', 'vale-10', 'vale-1'])).toEqual(['vale-1', 'vale-2', 'vale-10']);
  });
});
