import { describe, expect, it } from 'vitest';
import { downedSelf, helpPing, helpPrompt, HELP_PING_EVERY } from './HelpSign';
import { REVIVE_RANGE } from './NetGame';

describe('the help sign on a downed friend (the playtest of 2026-11-21)', () => {
  it('near enough to revive: how', () => {
    expect(helpPrompt(REVIVE_RANGE - 0.1, 24)).toBe('HOLD Q TO REVIVE');
  });
  it('far: a loud HELP with the time they have left and how far', () => {
    expect(helpPrompt(37.4, 24.2)).toBe('HELP! 0:25 · 37 m');
    expect(helpPrompt(120, null)).toBe('HELP! · 120 m');
  });
  it('the downed player is told they are waiting, for how long, and what a friend does', () => {
    const v = downedSelf(9.5);
    expect(v.title).toBe('YOU ARE DOWN');
    expect(v.line).toContain('0:10');
    expect(v.line).toMatch(/hold Q/i);
  });
  it('a heartbeat every few seconds while a friend lies down out of reach', () => {
    expect(helpPing(0, -1e9, true, false)).toBe(true);
    expect(helpPing(HELP_PING_EVERY - 0.1, 0, true, false)).toBe(false);
    expect(helpPing(HELP_PING_EVERY + 0.1, 0, true, false)).toBe(true);
    expect(helpPing(10, 0, false, false)).toBe(false);
    expect(helpPing(10, 0, true, true)).toBe(false); // (already at their side)
  });
});
