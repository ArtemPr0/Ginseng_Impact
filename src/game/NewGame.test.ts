import { describe, expect, it } from 'vitest';
import { NewGameGuard } from './NewGame';

describe('New Game asks twice (review 2026-11-22: one stray N wiped the save for good)', () => {
  it('the first press only arms it; a second within 3 s starts over', () => {
    const g = new NewGameGuard();
    expect(g.press(10, false)).toBe('arm');
    expect(g.press(11.5, false)).toBe('go');
  });
  it('a second press too late arms it again instead', () => {
    const g = new NewGameGuard();
    g.press(10, false);
    expect(g.press(14, false)).toBe('arm');
    expect(g.press(15, false)).toBe('go');
  });
  it('never in a session with friends', () => {
    const g = new NewGameGuard();
    expect(g.press(10, true)).toBe('no');
    expect(g.press(10.5, true)).toBe('no');
  });
});
