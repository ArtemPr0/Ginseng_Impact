import { describe, expect, it } from 'vitest';
import { Flashbacks, TITLE_SECONDS } from './Flashbacks';
import type { Cinematic } from './Cinematic';

const scene = (s: number): Cinematic => ({ shots: [{ seconds: s, from: { pos: [0, 0, 1], look: [0, 0, 0] }, to: { pos: [0, 0, 2], look: [0, 0, 0] } }], lines: [] });

describe('the flashback queue (v15)', () => {
  it('plays one at a time, in the order they came, each to its end', () => {
    const f = new Flashbacks();
    f.play({ id: 'a', title: 'A', actors: [], scene: scene(5) });
    f.play({ id: 'b', title: 'B', actors: [], scene: scene(5) });
    const a = f.update(0.1);
    expect(a.started?.id).toBe('a');
    expect(f.active).toBe(true);
    let ended: string | undefined;
    for (let i = 0; i < 60 && !ended; i++) ended = f.update(0.1).ended?.id;
    expect(ended).toBe('a');
    const b = f.update(0.1);
    expect(b.started?.id).toBe('b');
    for (let i = 0; i < 60; i++) f.update(0.1);
    expect(f.active).toBe(false);
    expect(f.update(0.1)).toEqual({});
  });

  it('shows the title card only at the start', () => {
    const f = new Flashbacks();
    f.play({ id: 'a', title: 'Memory · A', actors: [], scene: scene(20) });
    expect(f.update(0.1).title).toBe('Memory · A');
    for (let t = 0; t < TITLE_SECONDS; t += 0.5) f.update(0.5);
    expect(f.update(0.1).title).toBeNull();
  });
});

describe('the flashback queue, emptied', () => {
  it('drop() forgets what waits (the finale hands straight to the ending)', () => {
    const f = new Flashbacks();
    f.play({ id: 'a', title: 'A', actors: [], scene: scene(1) });
    f.play({ id: 'b', title: 'B', actors: [], scene: scene(1) });
    f.update(0.1);
    f.drop();
    for (let i = 0; i < 30; i++) f.update(0.1);
    expect(f.active).toBe(false);
  });
});
