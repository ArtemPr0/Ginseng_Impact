import { describe, expect, it } from 'vitest';
import { AutoQuality, nextMode, pickMode, settingsFor } from './Quality';

// The user's call of 2026-11-16: a Quality setting, Auto / High / Low, Auto picking by frame rate.
describe('Quality', () => {
  it('the URL wins, then what was saved, else Auto', () => {
    expect(pickMode('?quality=low', 'high')).toBe('low');
    expect(pickMode('', 'high')).toBe('high');
    expect(pickMode('', null)).toBe('auto');
    expect(pickMode('?quality=bogus', 'nonsense')).toBe('auto');
  });
  it('the button cycles Auto → High → Low → Auto', () => {
    expect(nextMode('auto')).toBe('high');
    expect(nextMode('high')).toBe('low');
    expect(nextMode('low')).toBe('auto');
  });
  it('Low halves what costs: lights, awake rubble, resolution, fracture variants', () => {
    const hi = settingsFor('high'), lo = settingsFor('low');
    expect(lo.lights).toBeLessThan(hi.lights);
    expect(lo.debris).toBeLessThan(hi.debris);
    expect(lo.maxRatio).toBeLessThan(hi.maxRatio);
    expect(lo.variants).toBe(1);
    expect(hi.variants).toBe(3);
  });
  it('blocks (v12, the user\'s call: about 1,500 pieces on High, 500 on Low): Low cuts buildings into fewer, bigger blocks', () => {
    const hi = settingsFor('high'), lo = settingsFor('low');
    expect(hi.blocks).toBe(1);
    expect(lo.blocks).toBeGreaterThan(0.3);
    expect(lo.blocks).toBeLessThan(0.5);
    expect(hi.debris).toBeGreaterThanOrEqual(800);
    expect(lo.debris).toBeGreaterThanOrEqual(300);
    expect(hi.fires).toBe(120);
    expect(lo.fires).toBe(40);
  });
  it('Auto drops to Low after 3 s of slow frames at the lowest resolution, and never flaps back', () => {
    const a = new AutoQuality();
    expect(a.level).toBe('high');
    for (let t = 0; t < 2.5; t += 0.1) a.update(0.1, 30, true);
    expect(a.level).toBe('high');
    for (let t = 0; t < 1; t += 0.1) a.update(0.1, 30, true);
    expect(a.level).toBe('low');
    for (let t = 0; t < 30; t += 0.1) a.update(0.1, 8, false);
    expect(a.level).toBe('low');
  });
  it('slow frames that still have resolution to give do not count; a fast frame resets the count', () => {
    const a = new AutoQuality();
    for (let t = 0; t < 5; t += 0.1) a.update(0.1, 30, false);
    expect(a.level).toBe('high');
    for (let t = 0; t < 2; t += 0.1) a.update(0.1, 30, true);
    a.update(0.1, 12, true);
    for (let t = 0; t < 2; t += 0.1) a.update(0.1, 30, true);
    expect(a.level).toBe('high');
  });
});

describe('Low gives a slow laptop more room (the playtest of 2026-11-25: "low fps")', () => {
  it('lets the resolution go lower and redraws the shadows less often than High', () => {
    const hi = settingsFor('high');
    const lo = settingsFor('low');
    expect(lo.minRatio).toBeLessThan(hi.minRatio);
    expect(lo.minRatio).toBeGreaterThanOrEqual(0.6);
    expect(lo.shadowEvery).toBeGreaterThan(hi.shadowEvery);
  });
});

describe('captureRatio (?capture= for trailer recording)', () => {
  it('is null without the parameter', async () => {
    const { captureRatio } = await import('./Quality');
    expect(captureRatio('?at=0,40')).toBeNull();
  });
  it('is 2 for ?capture=1 (supersample by default)', async () => {
    const { captureRatio } = await import('./Quality');
    expect(captureRatio('?at=0,40&capture=1')).toBe(2);
  });
  it('takes an explicit ratio, clamped to 0.5..3', async () => {
    const { captureRatio } = await import('./Quality');
    expect(captureRatio('?capture=1.5')).toBe(1.5);
    expect(captureRatio('?capture=9')).toBe(3);
    expect(captureRatio('?capture=0.1')).toBe(0.5);
  });
  it('forces High in pickMode when capturing, whatever is stored', async () => {
    const { pickMode } = await import('./Quality');
    expect(pickMode('?capture=1', 'low')).toBe('high');
    expect(pickMode('?capture=1&quality=low', 'auto')).toBe('high');
  });
});
