import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BannerQueue, CONTROLS, DamageNumbers, Hud, type HudActions, type NumberStyle } from './Hud';
import { Inventory } from '../items/Inventory';
import { ROSTER } from '../characters/roster';
import { BABBLE_CPS } from '../audio/Babble';

// ---------- the banner queue (pure) ----------

/** A fake clock in whole milliseconds, like the HUD's: `after` schedules and hands back a cancel; `advance` fires what is due, in order. */
function rig() {
  let now = 0;
  let seq = 0;
  const due: Array<{ at: number; seq: number; fn: () => void }> = [];
  const log: string[] = [];
  const stamp = () => (now / 1000).toFixed(2);
  const q = new BannerQueue({
    show: (text) => { log.push(`${stamp()} show ${text}`); },
    hide: () => { log.push(`${stamp()} hide`); },
    after: (seconds, fn) => {
      const timer = { at: now + Math.round(seconds * 1000), seq: seq++, fn };
      due.push(timer);
      return () => { const i = due.indexOf(timer); if (i >= 0) due.splice(i, 1); };
    },
  });
  const advance = (seconds: number) => {
    const end = now + Math.round(seconds * 1000);
    for (;;) {
      due.sort((a, b) => a.at - b.at || a.seq - b.seq);
      const next = due[0];
      if (!next || next.at > end) break;
      due.shift();
      now = next.at;
      next.fn();
    }
    now = end;
  };
  return { q, log, advance };
}

describe('BannerQueue', () => {
  it('keeps a lone banner up for its seconds (2.2 by default) and shows the next at once when the line is clear', () => {
    const { q, log, advance } = rig();
    q.push('Aboard · F talk · SPACE jump off');
    expect(log).toEqual(['0.00 show Aboard · F talk · SPACE jump off']);
    advance(2.19);
    expect(log).toHaveLength(1);
    advance(0.01);
    expect(log.at(-1)).toBe('2.20 hide');
    advance(3);
    q.push('Grabbed!', { seconds: 1 });
    expect(log.at(-1)).toBe('5.20 show Grabbed!');
    advance(1);
    expect(log.at(-1)).toBe('6.20 hide');
  });

  it('shows a banner pushed behind another once the current has had its 0.5 s, after a 0.2 s breath', () => {
    const { q, log, advance } = rig();
    q.push('+1500 Moon Shards');
    q.push('The Usurped Throne · complete');
    expect(log).toEqual(['0.00 show +1500 Moon Shards']);
    advance(0.49);
    expect(log).toHaveLength(1);
    advance(0.01);
    expect(log.at(-1)).toBe('0.50 hide');
    advance(0.19);
    expect(log.at(-1)).toBe('0.50 hide');
    advance(0.01);
    expect(log.at(-1)).toBe('0.70 show The Usurped Throne · complete');
    advance(2.2); // nothing waits behind it: it has its full seconds
    expect(log.at(-1)).toBe('2.90 hide');
  });

  it('lets a warning through 0.2 s after a banner that has had its 0.5 s (the glare fires 1.1 s after its warning)', () => {
    const { q, log, advance } = rig();
    q.push('Moonfall'); // a burst name, every Q press
    advance(1.1);
    q.push('The eye is gathering a glare · look away');
    expect(log.at(-1)).toBe('1.10 hide');
    advance(0.2);
    expect(log.at(-1)).toBe('1.30 show The eye is gathering a glare · look away');
    advance(2.2);
    expect(log.at(-1)).toBe('3.50 hide');
  });

  it('cuts the banner on screen short for a higher priority; equals keep arrival order; a lower one never hurries a higher', () => {
    const { q, log, advance } = rig();
    q.push('first');
    q.push('second');
    q.push('third');
    advance(0.1);
    q.push('urgent', { priority: 1 });
    expect(log.at(-1)).toBe('0.10 hide'); // cut short at once
    q.push('also urgent', { priority: 1 });
    advance(0.2);
    expect(log.at(-1)).toBe('0.30 show urgent');
    advance(0.5); // its equal waits behind it: it yields once it has had 0.5 s (the cut banner's timer must not fire first)
    expect(log.at(-1)).toBe('0.80 hide');
    advance(0.2);
    expect(log.at(-1)).toBe('1.00 show also urgent');
    advance(2.2); // only lower ones wait behind it: it keeps its full seconds
    expect(log.at(-1)).toBe('3.20 hide');
    advance(0.2);
    expect(log.at(-1)).toBe('3.40 show second');
    advance(0.7);
    expect(log.at(-1)).toBe('4.10 show third');
    advance(2.2);
    expect(log.at(-1)).toBe('6.30 hide');
    expect(log.filter((l) => l.includes(' show ')).map((l) => l.split(' show ')[1])).toEqual(['first', 'urgent', 'also urgent', 'second', 'third']);
  });

  it('never holds a banner past its own seconds, and a push during the breath waits for it', () => {
    const { q, log, advance } = rig();
    q.push('blink', { seconds: 0.3 });
    q.push('next');
    advance(0.3);
    expect(log.at(-1)).toBe('0.30 hide'); // 0.3 s is all it asked for
    advance(0.1);
    q.push('later'); // during the breath: waits its turn
    expect(log.at(-1)).toBe('0.30 hide');
    advance(0.1);
    expect(log.at(-1)).toBe('0.50 show next');
    advance(0.5);
    expect(log.at(-1)).toBe('1.00 hide');
    advance(0.2);
    expect(log.at(-1)).toBe('1.20 show later');
  });
});

describe('BannerQueue coalescing', () => {
  it('shows the same line pushed again and again in a row once (three webs in one volley)', () => {
    const { q, log, advance } = rig();
    q.push('Webbed!', { priority: 1 });
    q.push('Webbed!', { priority: 1 });
    advance(0.3);
    q.push('Webbed!', { priority: 1 });
    advance(5);
    expect(log).toEqual(['0.00 show Webbed!', '2.20 hide']);
  });

  it('merges a repeat into the same line still waiting, and keeps the higher priority of the two', () => {
    const { q, log, advance } = rig();
    q.push('Moonfall');
    q.push('Grabbed!');
    q.push('Grabbed!');
    advance(5);
    expect(log.filter((l) => l.includes(' show ')).map((l) => l.split(' show ')[1])).toEqual(['Moonfall', 'Grabbed!']);
    const b = rig();
    b.q.push('Moonfall');
    b.q.push('The eye is gathering a glare · look away');
    b.q.push('The eye is gathering a glare · look away', { priority: 1 });
    expect(b.log.at(-1)).toBe('0.00 hide'); // the repeat's priority cut the burst name short
    b.advance(0.2);
    expect(b.log.at(-1)).toBe('0.20 show The eye is gathering a glare · look away');
    b.advance(5);
    expect(b.log.filter((l) => l.includes(' show '))).toHaveLength(2);
  });

  it('shows a line again once another came between, or once it has gone', () => {
    const { q, log, advance } = rig();
    q.push('Grabbed!');
    q.push('Webbed!');
    q.push('Grabbed!');
    advance(3);
    expect(log.filter((l) => l.includes(' show ')).map((l) => l.split(' show ')[1])).toEqual(['Grabbed!', 'Webbed!', 'Grabbed!']);
    advance(5);
    q.push('Grabbed!');
    expect(log.at(-1)).toMatch(/show Grabbed!$/);
  });
});

// ---------- damage numbers (pure) ----------

/** A fake screen for DamageNumbers on the same kind of fake clock: what is up, with its text and style. */
function numbers() {
  let now = 0;
  let seq = 0;
  const due: Array<{ at: number; seq: number; fn: () => void }> = [];
  const up: Array<{ text: string; style: NumberStyle; color: number; bumps: number }> = [];
  const n = new DamageNumbers<{ text: string; style: NumberStyle; color: number; bumps: number }>({
    show: (text, color, style) => { const el = { text, style, color, bumps: 0 }; up.push(el); return el; },
    bump: (el, text) => { el.text = text; el.bumps++; },
    remove: (el) => { const i = up.indexOf(el); if (i >= 0) up.splice(i, 1); },
    after: (seconds, fn) => {
      const timer = { at: now + Math.round(seconds * 1000), seq: seq++, fn };
      due.push(timer);
      return () => { const i = due.indexOf(timer); if (i >= 0) due.splice(i, 1); };
    },
    now: () => now / 1000,
  });
  const advance = (seconds: number) => {
    const end = now + Math.round(seconds * 1000);
    for (;;) {
      due.sort((a, b) => a.at - b.at || a.seq - b.seq);
      const next = due[0];
      if (!next || next.at > end) break;
      due.shift();
      now = next.at;
      next.fn();
    }
    now = end;
  };
  return { n, up, advance, texts: () => up.map((e) => e.text) };
}

describe('DamageNumbers', () => {
  it('merges hits on one target within 0.25 s into one number that sums them ("312 ×2"), and pops it again', () => {
    const { n, up, advance, texts } = numbers();
    n.push(150, 0xff2a2a, 0, 0, { target: 7 });
    advance(0.1);
    n.push(162, 0xff2a2a, 0, 0, { target: 7 });
    expect(texts()).toEqual(['312 ×2']);
    expect(up[0].bumps).toBe(1);
    advance(0.25); // within 0.25 s of the last hit: the run goes on
    n.push(88, 0xff2a2a, 0, 0, { target: 7 });
    expect(texts()).toEqual(['400 ×3']);
    advance(0.26);
    n.push(50, 0xff2a2a, 0, 0, { target: 7 });
    expect(texts()).toEqual(['400 ×3', '50']);
  });

  it('shows a blow\'s comic word (BONK) in its own style, never merged, gone after a beat', () => {
    const { n, up, advance, texts } = numbers();
    n.push('BONK', 0xffd23a, 0, 0, { target: 3, bonk: true });
    n.push('WHACK', 0xffd23a, 0, 0, { target: 3, bonk: true });
    expect(texts()).toEqual(['BONK', 'WHACK']);
    expect(up.map((e) => e.style)).toEqual(['bonk', 'bonk']);
    advance(1);
    expect(texts()).toEqual([]);
  });

  it('keeps targets apart, never merges a crit with a plain hit, words or untargeted numbers', () => {
    const { n, up, texts } = numbers();
    n.push(10, 0, 0, 0, { target: 1 });
    n.push(20, 0, 0, 0, { target: 2 });
    n.push(30, 0xdfe6ff, 0, 0, { target: 1, crit: true });
    n.push(40, 0xdfe6ff, 0, 0, { target: 1, crit: true });
    n.push('Eclipse', 0xff2a2a, 0, 0, { target: 1, big: true });
    n.push(5, 0, 0, 0);
    n.push(5, 0, 0, 0);
    expect(texts()).toEqual(['10', '20', '70 ×2', 'Eclipse', '5', '5']);
    expect(up.map((e) => e.style)).toEqual(['hit', 'hit', 'crit', 'big', 'hit', 'hit']);
  });

  it('shows at most three numbers per target: the oldest gives way', () => {
    const { n, advance, texts } = numbers();
    for (const v of [1, 2, 3, 4]) { n.push(v, 0, 0, 0, { target: 9 }); advance(0.3); }
    expect(texts()).toEqual(['3', '4']); // 1 and 2 timed out (at 0.65 s and 0.95 s)
    const b = numbers();
    for (const v of [1, 2, 3, 4]) { b.n.push(v, 0, 0, 0, { target: 9, crit: v % 2 === 0 }); }
    expect(b.texts()).toEqual(['2', '3', '4']);
  });

  it('takes a number down after its life (0.65 s, 0.9 s for a crit or a word), a merged one counting from its last hit', () => {
    const { n, advance, texts } = numbers();
    n.push(12, 0, 0, 0, { target: 3 });
    n.push(99, 0, 0, 0, { target: 4, crit: true });
    advance(0.2);
    n.push(12, 0, 0, 0, { target: 3 });
    advance(0.64); // 0.84 s: the merged number's life began again at 0.2 s
    expect(texts()).toEqual(['24 ×2', '99']);
    advance(0.01);
    expect(texts()).toEqual(['99']);
    advance(0.05);
    expect(texts()).toEqual([]);
  });
});

// ---------- the HUD on a stubbed DOM ----------

/** The least DOM the Hud needs on these paths: innerHTML, textContent, classList, style, querySelector(All). */
function stubEl() {
  const classes = new Set<string>();
  return {
    innerHTML: '',
    textContent: '',
    style: {} as Record<string, string>,
    classList: {
      add: (c: string) => { classes.add(c); },
      remove: (c: string) => { classes.delete(c); },
      toggle: (c: string, on?: boolean) => { if (on ?? !classes.has(c)) classes.add(c); else classes.delete(c); },
      contains: (c: string) => classes.has(c),
    },
    querySelectorAll: () => [] as never[],
    querySelector: () => null,
    remove() {},
  };
}
type StubEl = ReturnType<typeof stubEl>;

/** A root whose querySelector hands out one stub per selector, kept, so a test can read what the Hud wrote. */
function stubContainer() {
  const els = new Map<string, StubEl>();
  const querySelector = (sel: string): StubEl => {
    let e = els.get(sel);
    if (!e) { e = stubEl(); els.set(sel, e); }
    return e;
  };
  return { ...stubEl(), querySelector };
}

const actions: HudActions = {
  onBuy: () => false, onSell() {}, onHire: () => 'ok', onCharm() {},
      onEquip: () => false, onUse: () => false, onDrop() {}, onClose() {},
};

describe('Hud satchel', () => {
  it('names the currency Moon Shards, the wielder by display name, and lets the knight take a sword but not a bow', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    const inv = new Inventory();
    inv.equip(inv.add('hunters-bow'), 'archer', 'bow');
    inv.add('mist-blade');
    inv.add('moonstring-bow');
    hud.bind(actions, inv);
    hud.setParty(ROSTER, 0); // Sir Aldric, the greatsword hand
    hud.inventoryPanel();
    const html = root.querySelector('#hud-dialog').innerHTML;
    expect(html).toContain('Gold Coins');
    expect(html).not.toContain('Moon Shards');
    expect(html).not.toContain('Diamonds');
    expect(html).not.toContain('◆');
    expect(html).toContain('equipped by Wren');
    expect(html).not.toContain('equipped by archer');
    expect(html).toContain('Sir Aldric wields a greatsword');
    const rows = html.split('<div class="row">');
    const blade = rows.find((r) => r.includes('Bittersweet Blade'))!;
    expect(blade).toContain('data-act="equip"');
    expect(blade).not.toContain('disabled');
    expect(blade).toContain('Equip on Sir Aldric');
    const bow = rows.find((r) => r.includes('Moonstring Bow'))!;
    expect(bow).toContain('disabled');
  });
});

describe('Hud banner', () => {
  beforeEach(() => { vi.useFakeTimers(); (globalThis as { window?: unknown }).window = globalThis; });
  afterEach(() => { vi.useRealTimers(); delete (globalThis as { window?: unknown }).window; });

  it('drives the banner element on window timers: the text, the show class, the 0.5 s yield and the 0.2 s breath', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    const banner = root.querySelector('#hud-banner');
    hud.announce('+1500 Moon Shards');
    hud.announce('The Usurped Throne · complete');
    expect(banner.textContent).toBe('+1500 Moon Shards');
    expect(banner.classList.contains('show')).toBe(true);
    vi.advanceTimersByTime(499);
    expect(banner.classList.contains('show')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(banner.classList.contains('show')).toBe(false);
    vi.advanceTimersByTime(199);
    expect(banner.classList.contains('show')).toBe(false);
    vi.advanceTimersByTime(1);
    expect(banner.textContent).toBe('The Usurped Throne · complete');
    expect(banner.classList.contains('show')).toBe(true);
    vi.advanceTimersByTime(2199);
    expect(banner.classList.contains('show')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(banner.classList.contains('show')).toBe(false);
  });

  it('cuts the banner short for a higher priority and clears the timer it no longer needs', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    const banner = root.querySelector('#hud-banner');
    hud.announce('Moonfall');
    vi.advanceTimersByTime(100);
    hud.announce('Grabbed!', { priority: 1 });
    expect(banner.classList.contains('show')).toBe(false);
    vi.advanceTimersByTime(200);
    expect(banner.textContent).toBe('Grabbed!');
    expect(banner.classList.contains('show')).toBe(true);
    vi.advanceTimersByTime(2199); // the cut banner's own timers (due at 500 ms) must not take this one down
    expect(banner.classList.contains('show')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(banner.classList.contains('show')).toBe(false);
  });
});

describe('Hud hype', () => {
  beforeEach(() => { vi.useFakeTimers(); (globalThis as { window?: unknown }).window = globalThis; });
  afterEach(() => { vi.useRealTimers(); delete (globalThis as { window?: unknown }).window; });

  it('pops a callout sized by its tier', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.hype('Saucy!!', 2);
    const el = root.querySelector('#hud-hype');
    expect(el.textContent).toBe('Saucy!!');
    expect(el.classList.contains('show')).toBe(true);
    expect(el.classList.contains('tier-2')).toBe(true);
    hud.hype('Triple Sip!', 3);
    expect(el.classList.contains('tier-2')).toBe(false);
    expect(el.classList.contains('tier-3')).toBe(true);
  });

  it('shows an earned title with its quip, then hides it', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.titleEarned('Skill Issue', 'The floor was very comfortable.');
    const el = root.querySelector('#hud-toast');
    expect(el.innerHTML).toContain('Skill Issue');
    expect(el.innerHTML).toContain('The floor was very comfortable.');
    expect(el.classList.contains('show')).toBe(true);
    vi.advanceTimersByTime(4200);
    expect(el.classList.contains('show')).toBe(false);
  });

  it('queues titles earned together, one after the other', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.titleEarned('Murderhobo', 'a');
    hud.titleEarned('Moist', 'b');
    const el = root.querySelector('#hud-toast');
    expect(el.innerHTML).toContain('Murderhobo');
    vi.advanceTimersByTime(4600);
    expect(el.innerHTML).toContain('Moist');
  });

  it('fills the experience bar', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.setXp(0.4);
    expect(root.querySelector('#hud-xp-fill').style.width).toBe('40%');
    hud.setXp(2);
    expect(root.querySelector('#hud-xp-fill').style.width).toBe('100%');
  });

  // The full pass of 2026-11-15 ("addictive and dopamine based"): every kill shows what it paid, over the bar.
  it('pops the experience a kill paid over the bar, and adds up kills that land together', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.xpPop(12);
    const el = root.querySelector('#hud-xp-pop');
    expect(el.textContent).toBe('+12 XP');
    expect(el.classList.contains('show')).toBe(true);
    expect(root.querySelector('#hud-xp').classList.contains('gain')).toBe(true);
    vi.advanceTimersByTime(300);
    hud.xpPop(8);
    expect(el.textContent).toBe('+20 XP');
    vi.advanceTimersByTime(2000);
    hud.xpPop(5);
    expect(el.textContent).toBe('+5 XP');
    // Once the last pop has faded (1.1 s), the next one starts afresh.
    vi.advanceTimersByTime(1050);
    hud.xpPop(7);
    expect(el.textContent).toBe('+7 XP');
  });
});

// The playtest of 2026-11-14 ("NPC interactions are boring… add unique voices"): a line types out letter by letter
// while the NPC babbles it (audio/Babble), at the babble's pace.
describe('Hud dialogue', () => {
  it('types the line out letter by letter at the babble pace, escaped', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.bind(actions, new Inventory());
    hud.dialogue({ name: 'Gerald', title: 'Octopus' }, { line: 'Hi <you>!', choices: [] });
    const html = root.querySelector('#hud-dialog').innerHTML;
    const chars = [...html.matchAll(/<span class="dlg-ch" style="animation-delay:([\d.]+)s">([^<]*)<\/span>/g)];
    expect(chars.map((m) => m[2]).join('')).toBe('Hi &lt;you&gt;!');
    expect(Number(chars[3][1])).toBeCloseTo(3 / BABBLE_CPS, 2);
  });
});

describe('Hud spell bar (2026-11-16; ten keys since round 10)', () => {
  const cds = (n = 0) => [n, n, n, n, n, n, n];
  const ok = (r = true) => [r, r, r, r, r, r, r];
  it('draws seven slots with their number keys, code-drawn icons in the slot colour, and conic cooldowns', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.setBar('knight', 2, [0, 0, 0.5, 0, 1, 0, 0], ok(), 0.4);
    const html = root.querySelector('#hud-spells').innerHTML;
    for (const k of ['1', '2', '3', '4', '5', '6', '7']) expect(html).toContain(`>${k}<`);
    expect(html).toContain('Earthsplitter');
    expect(html).toContain('Stone Wall');
    // (Keys 8 and 9 hold round 10's Crimson Domain and Gather; key 0 round 11's Worldbreaker.)
    expect(html).toContain('Crimson Domain');
    expect(html).toContain('Worldbreaker');
    expect(html.match(/<svg/g)?.length).toBe(10);
    expect(html).toContain('180deg');
    expect(html).toContain('#ff3a4a');
  });
  it('marks the picked slot and fills the burst slot with its energy', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.setBar('wizard', 6, cds(), ok(), 0.5);
    const html = root.querySelector('#hud-spells').innerHTML;
    expect(html.match(/hud-spell panel[^"]* picked/g)?.length).toBe(1);
    expect(html).toMatch(/picked[^>]*title="Telekinesis"/);
    expect(html).toContain('height:50%');
  });
  it('the second page (Shift+1-0): shown when a slot on it is picked, its keys marked with Shift', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    const all = <T,>(v: T): T[] => Array<T>(30).fill(v);
    hud.setBar('knight', 11, all(0), all(true), 0);
    const html = root.querySelector('#hud-spells').innerHTML;
    expect(html.match(/<svg/g)?.length).toBe(7);
    expect(html).toContain('Stone Ring');
    expect(html).not.toContain('Earthsplitter');
    expect(html).toContain('>⇧1<');
    expect(html).toMatch(/picked[^>]*title="Spike Row"/);
  });
  it('ten keys per page (round 10): 8, 9 and 0 drawn too, empty ones as sockets', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    const all = <T,>(v: T): T[] => Array<T>(30).fill(v);
    hud.setBar('knight', 11, all(0), all(true), 0);
    const html = root.querySelector('#hud-spells').innerHTML;
    expect(html.match(/class="hud-spell /g)?.length).toBe(10);
    expect(html).toContain('>⇧0<');
    expect(html.match(/hud-spell panel empty/g)?.length).toBe(3);
  });
  it("Orlan's second page holds Convergence on Shift+8 (round 11)", () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    const all = <T,>(v: T): T[] => Array<T>(30).fill(v);
    hud.setBar('wizard', 17, all(0), all(true), 0);
    const html = root.querySelector('#hud-spells').innerHTML;
    expect(html.match(/<svg/g)?.length).toBe(8);
    expect(html).toMatch(/picked[^>]*title="Convergence"/);
    expect(html).toContain('>⇧8<');
  });
  it('the title lists its controls as a few keys, each with what it does (2026-12-29: it was one paragraph of 1,100 characters)', () => {
    const root = stubContainer();
    new Hud(root as unknown as HTMLElement);
    expect(CONTROLS.length).toBeLessThanOrEqual(12);
    for (const [key, does] of CONTROLS) {
      expect(key.length).toBeLessThanOrEqual(12);
      expect(does.length).toBeLessThanOrEqual(66); // (a line, never a paragraph again)
      expect(root.innerHTML).toContain(`<div class="hud-key">${key}</div><div class="hud-does">${does}</div>`);
    }
    const keys = CONTROLS.map(([k]) => k);
    for (const k of ['WASD', 'SPACE', 'LEFT CLICK', 'RIGHT CLICK', '1 – 0', 'F1 F2 F3', 'ESC']) expect(keys).toContain(k);
    // The second and third bars are still told of (the spells themselves are named on the bar, not here).
    expect(CONTROLS.map(([, d]) => d).join(' ')).toContain('SHIFT or ALT');
    // What no bar tells: each hero's own trick keeps a row (the grab, the mushroom rise and the ice, what telekinesis does with a click).
    const row = (key: string) => CONTROLS.find(([k]) => k === key)?.[1] ?? '';
    expect(row('KNIGHT')).toMatch(/G grabs.*throws/);
    expect(row('ARCHER')).toMatch(/hold SPACE.*mushrooms.*ice.*X lets go/);
    expect(row('WIZARD')).toMatch(/7 lifts.*RIGHT CLICK.*throws.*release/);
    expect(root.innerHTML).not.toContain("Aldric's Worldbreaker");
  });
  it('nothing of the game\'s HUD shows under the title or the pause screen: the root is "veiled" while the prompt is up', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    expect(root.classList.contains('veiled')).toBe(true); // (the title, before the first frame)
    hud.setLocked(false);
    expect(root.classList.contains('veiled')).toBe(true);
    hud.setLocked(true);
    expect(root.classList.contains('veiled')).toBe(false);
    hud.setLocked(false); // (the pause screen)
    expect(root.classList.contains('veiled')).toBe(true);
  });
  it('a panel (the bag, a talk) is no veil: the HUD stays behind it, dimmed, as before', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.bind(actions, new Inventory());
    hud.setParty(ROSTER, 0);
    hud.setLocked(true);
    hud.inventoryPanel();
    hud.setLocked(false);
    expect(root.classList.contains('veiled')).toBe(false);
    hud.close();
    hud.setLocked(false);
    expect(root.classList.contains('veiled')).toBe(true);
  });
  it('swaps to the next hero\'s bar on a switch', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.setBar('knight', 2, cds(), ok(), 0);
    hud.setBar('wizard', 2, cds(), ok(), 0);
    const html = root.querySelector('#hud-spells').innerHTML;
    expect(html).toContain('Black Hole');
    expect(html).not.toContain('Earthsplitter');
  });
});

describe('Hud boss card (the playtest of 2026-11-21)', () => {
  beforeEach(() => { vi.useFakeTimers(); (globalThis as { window?: unknown }).window = globalThis; });
  afterEach(() => { vi.useRealTimers(); delete (globalThis as { window?: unknown }).window; });

  it('keeps the boss bar inside its panel, whatever share it is handed', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.setBoss('The Moon Wyrm', 'That Circles the Lonely Towers', 1.8, true);
    expect(root.querySelector('#hud-boss-fill').style.width).toBe('100%');
    hud.setBoss('The Moon Wyrm', 'That Circles the Lonely Towers', -0.2, true);
    expect(root.querySelector('#hud-boss-fill').style.width).toBe('0%');
  });

  it('gives each boss in the fight its own bar (the playtest of 2026-11-25: two bosses at once)', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.setBosses([
      { name: 'The Pass Beast', title: 'Terror of the Mountain Pass', fraction: 0.5 },
      { name: 'The Gorge Troll', title: 'Red-Eyed Keeper of the Chasm', fraction: 0.25 },
    ]);
    expect(root.querySelector('#hud-boss').style.display).toBe('block');
    expect(root.querySelector('#hud-boss-name').textContent).toBe('The Pass Beast');
    expect(root.querySelector('#hud-boss-fill').style.width).toBe('50%');
    const more = root.querySelector('#hud-boss-more').innerHTML;
    expect(more).toContain('The Gorge Troll');
    expect(more).toContain('width:25%');
    hud.setBosses([{ name: 'a', title: '', fraction: 1 }, { name: 'Gerald & <Kin>', title: '', fraction: 1 }]);
    expect(root.querySelector('#hud-boss-more').innerHTML).toContain('Gerald &amp; &lt;Kin&gt;');
    hud.setBosses([{ name: 'The Pass Beast', title: '', fraction: 0.4 }]);
    expect(root.querySelector('#hud-boss-more').innerHTML).toBe('');
    hud.setBosses([]);
    expect(root.querySelector('#hud-boss').style.display).toBe('none');
  });

  it('marks a boss in the world with a BOSS tag over it, a common mob with its plain bar', () => {
    const made: { className: string; innerHTML: string; style: Record<string, string>; querySelector: (s: string) => unknown; classList: { toggle: (c: string, on: boolean) => void } }[] = [];
    const g = globalThis as { document?: unknown };
    const had = g.document;
    g.document = { createElement: () => { const el = { className: '', innerHTML: '', style: {} as Record<string, string>, dataset: {}, querySelector: () => ({ style: {}, dataset: {}, textContent: '' }), classList: { toggle(c: string, on: boolean) { el.className = on ? `${el.className} ${c}`.trim() : el.className.split(' ').filter((x) => x !== c).join(' '); } } }; made.push(el); return el; } };
    try {
      const order: unknown[] = [];
      const root = { ...stubContainer(), firstChild: 'card', appendChild(el: unknown) { order.push(el); }, insertBefore(el: unknown, before: unknown) { order.unshift(el); expect(before).toBe('card'); } };
      const hud = new Hud(root as unknown as HTMLElement);
      hud.enemyBar(1, 'The Gorge Troll', 10, 10, 0.5, null, true, null, true);
      hud.enemyBar(2, 'Gloom Wolf', 10, 10, 0.5, null, true, null);
      expect(made[0].className).toContain('boss');
      expect(made[0].innerHTML).toContain('BOSS');
      expect(made[1].className).not.toContain('boss');
      // Under every panel (the card, the hero's HP, the damage numbers come after them): first in the HUD.
      expect(order[0]).toBe(made[1]);
      expect(order[1]).toBe(made[0]);
    } finally { g.document = had; }
  });

  it('shows a boss intro as a two-line card (name, then title), not one long wrapping line', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    const banner = root.querySelector('#hud-banner');
    hud.bossIntro('The Moon Wyrm', 'That Circles the Lonely Towers');
    expect(banner.classList.contains('card')).toBe(true);
    expect(banner.innerHTML).toContain('<div class="hud-banner-main">The Moon Wyrm</div>');
    expect(banner.innerHTML).toContain('<div class="hud-banner-sub">That Circles the Lonely Towers</div>');
    vi.advanceTimersByTime(3200);
    hud.announce('+1500 Moon Shards');
    expect(banner.classList.contains('card')).toBe(false);
    expect(banner.textContent).toBe('+1500 Moon Shards');
  });

  it('escapes what it writes into the card', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.bossIntro('<b>x</b>', '');
    expect(root.querySelector('#hud-banner').innerHTML).toContain('&lt;b&gt;x&lt;/b&gt;');
  });
});

describe('Hud flashback (v15, "Who We Were")', () => {
  it('closes the letterbox in, shows who speaks and what, the memory\'s title card, and clears it all after', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.cinema(1, { who: 'Sir Aldric', text: 'This chair.' }, 'Memory · The Crown');
    const el = root.querySelector('#hud-cinema');
    expect(el.classList.contains('on')).toBe(true);
    expect(el.style['--bars']).toBe('1');
    expect(root.querySelector('#hud-cine-who').textContent).toBe('Sir Aldric');
    expect(root.querySelector('#hud-cine-line').textContent).toBe('This chair.');
    expect(root.querySelector('#hud-cine-title').textContent).toBe('Memory · The Crown');
    hud.cinema(0, null, null);
    expect(el.classList.contains('on')).toBe(false);
    expect(root.querySelector('#hud-cine-line').textContent).toBe('');
  });
});

describe('Hud tracker and journal (v15)', () => {
  it('marks the main story MAIN STORY in gold over its title', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.setQuests([{ title: 'Who We Were', objective: 'Win them back.', main: true }, { title: 'Rose', objective: 'Find it.' }]);
    const html = root.querySelector('#hud-quests').innerHTML;
    expect(html.split('MAIN STORY').length).toBe(2);
    expect(html.indexOf('MAIN STORY')).toBeLessThan(html.indexOf('Who We Were'));
  });

  it('lists the nine memories in the journal, the ones back with a replay button, the rest as unknown', () => {
    const root = stubContainer();
    const hud = new Hud(root as unknown as HTMLElement);
    hud.bind(actions, new Inventory());
    hud.journal([], [{ id: 'crown', title: 'The Crown', hero: 'Sir Aldric', gist: 'I sat on it.', back: true }, { id: 'last-puff', title: 'The Last Puff', hero: 'Orlan', gist: '', back: false }]);
    const html = root.querySelector('#hud-dialog').innerHTML;
    expect(html).toContain('Memories 1/2');
    expect(html).toContain('data-replay="crown"');
    expect(html).not.toContain('data-replay="last-puff"');
    expect(html).not.toContain('The Last Puff');
  });
});
