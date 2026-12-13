import { describe, expect, it } from 'vitest';
import { Events } from './Events';
import { AFTER, AWAKEN_SECONDS, CARD_AT, CONCERT_SECONDS, CONTINUE_LABEL, CREDITS, Ending, GOLDGRIN_LINE, MOON_CRESCENT, SONG, awakenLook, type EndingHooks } from './Ending';

function rig(extra: Partial<EndingHooks> = {}) {
  const events = new Events();
  const log: string[] = [];
  let cont: (() => void) | null = null;
  let left = false;
  const ending = new Ending({
    events,
    play: (id) => log.push(`play:${id}`),
    awaken: (t) => { if (t === 0) log.push('awaken'); },
    concert: () => log.push('concert'),
    bubble: (text) => log.push(`bubble:${text}`),
    titleCard: (artist, title) => log.push(`card:${artist}:${title}`),
    credits: (lines, button, onContinue) => { log.push(`credits:${lines.length}:${button}`); cont = onContinue; },
    onPlus: () => log.push('plus'),
    leftParty: () => left,
    disperse: () => log.push('disperse'),
    ...extra,
  });
  const run = (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) ending.update(0.05); };
  return { events, ending, log, run, cont: () => cont, leave: () => { left = true; } };
}

describe('Ending', () => {
  it('waits for the homecoming flashback first ("Who We Are", v15), then plays once', () => {
    let go: (() => void) | null = null;
    const { events, ending, log } = rig({ before: (start) => { log.push('finale'); go = start; } });
    events.emit({ kind: 'quest', id: 'silence', stage: 'ended' });
    expect(log).toEqual(['finale']);
    expect(ending.phase).toBe('idle');
    events.emit({ kind: 'quest', id: 'silence', stage: 'ended' });
    expect(log).toEqual(['finale']);
    go!();
    expect(ending.phase).toBe('awaken');
    expect(log.filter((l) => l === 'play:ending')).toHaveLength(1);
  });

  it('plays when the Silent Kingdom ends, and only once', () => {
    const { events, ending, log } = rig();
    events.emit({ kind: 'quest', id: 'silence', stage: 'told' });
    expect(ending.played).toBe(false);
    events.emit({ kind: 'quest', id: 'silence', stage: 'ended' });
    events.emit({ kind: 'quest', id: 'silence', stage: 'ended' });
    expect(log.filter((l) => l === 'play:ending')).toHaveLength(1);
    expect(ending.phase).toBe('awaken');
    expect(ending.cinematic).toBe(true);
  });

  it('runs awaken → concert (bubble, title card) → credits → New Game+ → after-party → home', () => {
    const { events, ending, log, run, cont, leave } = rig();
    events.emit({ kind: 'quest', id: 'silence', stage: 'ended' });
    run(AWAKEN_SECONDS - 0.2);
    expect(ending.phase).toBe('awaken');
    run(0.4);
    expect(ending.phase).toBe('concert');
    run(CARD_AT + 0.2);
    expect(log).toContain(`bubble:${GOLDGRIN_LINE}`);
    expect(log).toContain(`card:${SONG.artist}:${SONG.title}`);
    run(CONCERT_SECONDS);
    expect(ending.phase).toBe('credits');
    expect(ending.cinematic).toBe(false);
    expect(ending.holdsMusic).toBe(true);
    expect(log).toContain(`credits:${CREDITS.length}:${CONTINUE_LABEL}`);
    cont()!();
    expect(log).toContain('plus');
    expect(ending.phase).toBe('afterparty');
    run(2);
    expect(log).not.toContain('disperse');
    leave();
    run(0.1);
    expect(ending.phase).toBe('done');
    expect(log.filter((l) => l === 'disperse')).toHaveLength(1);
    expect(log.indexOf('awaken')).toBeLessThan(log.indexOf('concert'));
  });

  it('the awakening: windows ×3.5 in the middle, the moon full and warm, the eyes cyan; it settles to the after-look', () => {
    const a = awakenLook(0);
    expect(a.windows).toBeCloseTo(1, 6);
    expect(a.crescent).toBeCloseTo(MOON_CRESCENT, 6);
    expect(a.eyes).toBe(0);
    const mid = awakenLook(4.5);
    expect(mid.windows).toBeCloseTo(3.5, 6);
    expect(mid.aurora).toBe(1);
    const end = awakenLook(AWAKEN_SECONDS);
    expect(end.eyes).toBe(1);
    expect(end.crescent).toBeCloseTo(AFTER.crescent, 6);
    expect(end.dolly).toBe(1);
    const later = awakenLook(20);
    expect(later.windows).toBeCloseTo(AFTER.windows, 6);
    expect(later.warm).toBeCloseTo(AFTER.warm, 6);
  });

  it('a save from after the ending keeps the after-look and never replays it', () => {
    const { events, ending, log } = rig();
    ending.restore(true);
    expect(ending.after).toBe(true);
    events.emit({ kind: 'quest', id: 'silence', stage: 'ended' });
    expect(log).not.toContain('play:ending');
  });

  it('a save from after the ending puts the after-look back on the world (review G5, round 10)', () => {
    const looks: Array<ReturnType<typeof awakenLook>> = [];
    const { ending } = rig({ look: (l) => looks.push(l) });
    ending.restore(false);
    expect(looks).toEqual([]);
    ending.restore(true);
    expect(looks).toHaveLength(1);
    expect(looks[0].windows).toBeCloseTo(AFTER.windows, 6);
    expect(looks[0].crescent).toBeCloseTo(AFTER.crescent, 6);
    expect(looks[0].warm).toBeCloseTo(AFTER.warm, 6);
    expect(looks[0].eyes).toBe(1);
    expect(looks[0].aurora).toBe(1);
  });

  it('the song title is the game’s own', () => {
    // (Never a real song's title: the user's rule for anything this game names.)
    expect(SONG.title).toBe('Five Voices Home');
  });
});

describe('the credits name the music (the sound overhaul of 2026-11-19: licensed tracks, CC BY needs its credit)', () => {
  it('credit every track by title and artist, with the licence for each CC BY one, and no longer claim the music is synthesised', async () => {
    const tracks = (await import('../data/music-tracks.json')).default as Array<{ title: string; artist: string; licence: string }>;
    const text = CREDITS.join('\n');
    expect(text).not.toMatch(/synthesised by the game/i);
    for (const t of tracks) {
      const line = CREDITS.find((l) => l.includes(t.title) && l.includes(t.artist));
      expect(line, t.title).toBeTruthy();
      if (t.licence.startsWith('CC BY')) expect(line).toContain(t.licence);
    }
  });
});
