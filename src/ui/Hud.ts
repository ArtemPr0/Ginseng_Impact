import { BAR, BAR_SIZE, barPage, keyLabel } from '../combat/SpellBar';
import type { CharacterDef } from '../characters/roster';
import { BABBLE_CPS } from '../audio/Babble';
import { ELEMENT_COLOR, ROSTER } from '../characters/roster';
import type { Element } from '../combat/Elements';
import { ITEMS, RARITY_NAME, canWield } from '../items/Items';
import type { Inventory } from '../items/Inventory';
import type { NpcDef } from '../world/NPCs';
import { glyph } from './glyphs';
import type { DialogueNode } from '../game/Dialogue';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export interface HudActions {
  onBuy(itemId: string, price: number): boolean;
  onSell(uid: number, count: number): void;
  /** Hires the NPC: 'ok', or why not ('poor': not enough shards, 'full': three companions already). */
  onHire(npc: NpcDef): 'ok' | 'poor' | 'full';
  onEquip(uid: number): boolean;
  /** Puts a charm in the active hero's slot, or takes it out if it is already there. */
  onCharm(uid: number): void;
  /** Puts a head item on the active hero's head, or takes it off if it is already there. */
  onHead?(uid: number): void;
  onUse(uid: number): boolean;
  onDrop(uid: number): void;
  onClose(): void;
  /** Plays a memory's flashback again (the journal's Replay, v15). */
  onReplay?(memoryId: string): void;
}

export type Panel = 'none' | 'talk' | 'shop' | 'inventory';

export interface BannerOpts {
  /** How long the banner stays, in seconds (2.2 by default), while nothing waits behind it. */
  seconds?: number;
  /** A higher priority goes ahead of the ones still waiting and cuts a lower one on screen short (0 by default). */
  priority?: number;
}

/** A breath of dark between two banners, so the second one visibly steps in (the fade is 120 ms). */
const BANNER_GAP = 0.2;

const escHtml = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** The least a banner stays once another waits behind it: long enough to read, short enough that nothing queues for long. */
const BANNER_MIN = 0.5;

/**
 * The banner line, one message at a time, in order of arrival. A banner keeps the screen for its seconds while nothing waits;
 * once a message of its own priority or higher is waiting it yields as soon as it has had BANNER_MIN, and a higher priority
 * cuts it short at once, so a backlog never holds a warning for long. Pure: the HUD lends it show/hide and a timer.
 */
export class BannerQueue {
  private readonly waiting: Array<{ text: string; seconds: number; priority: number }> = [];
  /** The banner on screen: its text, whether it has had its BANNER_MIN, and the cancel of the timer that will take it down. */
  private current: { text: string; priority: number; settled: boolean; cancel: () => void } | null = null;
  /** In the breath between two banners. */
  private resting = false;

  constructor(private readonly io: { show(text: string): void; hide(): void; after(seconds: number, fn: () => void): () => void }) {}

  push(text: string, { seconds = 2.2, priority = 0 }: BannerOpts = {}): void {
    // The same line again right behind itself (three webs in one volley, a warning repeated) shows once: a repeat of
    // the last one waiting merges into it (keeping the higher priority), a repeat of the one on screen with nothing
    // behind it is already being read.
    const tail = this.waiting[this.waiting.length - 1];
    if (tail?.text === text) {
      if (priority <= tail.priority) return;
      this.waiting.pop();
      seconds = Math.max(seconds, tail.seconds);
    } else if (!tail && this.current?.text === text) {
      this.current.priority = Math.max(this.current.priority, priority);
      return;
    }
    // Behind everything waiting with the same or a higher priority, ahead of the lower ones.
    let i = this.waiting.length;
    while (i > 0 && this.waiting[i - 1].priority < priority) i--;
    this.waiting.splice(i, 0, { text, seconds, priority });
    const cur = this.current;
    if (!cur) { if (!this.resting) this.next(); return; }
    // A higher priority takes the screen now; an equal one as soon as the banner there has had its BANNER_MIN.
    if (priority > cur.priority || (priority === cur.priority && cur.settled)) this.takeDown();
  }

  /** Whether something of at least `priority` is waiting (the first in line has the highest). */
  private waitingFor(priority: number): boolean {
    return this.waiting.length > 0 && this.waiting[0].priority >= priority;
  }

  private next(): void {
    const item = this.waiting.shift();
    if (!item) return;
    const cur = { text: item.text, priority: item.priority, settled: false, cancel: () => {} };
    this.current = cur;
    this.io.show(item.text);
    const head = Math.min(BANNER_MIN, item.seconds);
    cur.cancel = this.io.after(head, () => {
      cur.settled = true;
      if (item.seconds <= head || this.waitingFor(cur.priority)) this.takeDown();
      else cur.cancel = this.io.after(item.seconds - head, () => this.takeDown());
    });
  }

  /** Takes the banner down; after the breath, the next one waiting goes up. */
  private takeDown(): void {
    const cur = this.current;
    if (!cur) return;
    cur.cancel();
    this.current = null;
    this.io.hide();
    this.resting = true;
    this.io.after(BANNER_GAP, () => { this.resting = false; this.next(); });
  }
}

/** Seconds within which another hit on the same target joins its number ("312 ×2"). */
export const NUMBER_MERGE = 0.25;
/** The most numbers one target shows at once: the oldest gives way. */
export const NUMBERS_PER_TARGET = 3;
/** How a number is drawn: a plain hit, a word or a big number (reactions), a crit (bigger, moon-white, one pop). */
/** A plain hit, a big one (a reaction's name), a crit, or a blow's comic word (Juice.bonkWord: BONK, ZAP). */
export type NumberStyle = 'hit' | 'big' | 'crit' | 'bonk';
/** Seconds a number stays up (the CSS animations run as long). */
const NUMBER_LIFE: Record<NumberStyle, number> = { hit: 0.65, big: 0.9, crit: 0.9, bonk: 0.75 };

export interface NumberIo<T> {
  /** Puts a number up at (x, y) on screen. */
  show(text: string, color: number, style: NumberStyle, x: number, y: number): T;
  /** Another hit joined it: its new text, and its pop played again. */
  bump(el: T, text: string): void;
  remove(el: T): void;
  after(seconds: number, fn: () => void): () => void;
  /** The clock, in seconds. */
  now(): number;
}

/**
 * The damage numbers over the targets. Hits on one target that land within NUMBER_MERGE seconds of the last one join a
 * single number that sums them ("312 ×2") and pops again, its life starting over; crits only join crits, words never
 * join. A target shows at most NUMBERS_PER_TARGET numbers (the oldest goes); numbers without a target never merge.
 * Pure: the HUD lends it the DOM and a timer.
 */
export class DamageNumbers<T> {
  private readonly byTarget = new Map<number, Array<{ el: T; style: NumberStyle; sum: number | null; hits: number; at: number; cancel: () => void }>>();

  constructor(private readonly io: NumberIo<T>) {}

  push(value: number | string, color: number, x: number, y: number, { big = false, crit = false, bonk = false, target = null }: { big?: boolean; crit?: boolean; bonk?: boolean; target?: number | null } = {}): void {
    const style: NumberStyle = bonk ? 'bonk' : crit ? 'crit' : big ? 'big' : 'hit';
    const now = this.io.now();
    const list = target === null ? null : this.byTarget.get(target) ?? [];
    const last = list?.[list.length - 1];
    if (last && typeof value === 'number' && last.sum !== null && last.style === style && now - last.at <= NUMBER_MERGE) {
      last.sum += value;
      last.hits++;
      last.at = now;
      this.io.bump(last.el, `${last.sum} ×${last.hits}`);
      last.cancel();
      last.cancel = this.io.after(NUMBER_LIFE[style], () => this.drop(target, last));
      return;
    }
    const live = { el: this.io.show(String(value), color, style, x, y), style, sum: typeof value === 'number' ? value : null, hits: 1, at: now, cancel: () => {} };
    live.cancel = this.io.after(NUMBER_LIFE[style], () => this.drop(target, live));
    if (!list || target === null) return;
    list.push(live);
    this.byTarget.set(target, list);
    while (list.length > NUMBERS_PER_TARGET) { const old = list.shift()!; old.cancel(); this.io.remove(old.el); }
  }

  private drop(target: number | null, live: { el: T }): void {
    this.io.remove(live.el);
    if (target === null) return;
    const list = this.byTarget.get(target);
    if (!list) return;
    const i = list.indexOf(live as (typeof list)[number]);
    if (i >= 0) list.splice(i, 1);
    if (!list.length) this.byTarget.delete(target);
  }
}

/** The lock-on marker: a ring with four ticks and a dotted inner ring, in the rune colour (the CSS turns it in steps). */
const LOCK_SVG = `<svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true"><circle cx="18" cy="18" r="11" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="18" cy="18" r="6.5" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 3"/><path d="M18 1.5v6M18 28.5v6M1.5 18h6M28.5 18h6" stroke="currentColor" stroke-width="1.5"/></svg>`;


const ESC: Record<string, string> = { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' };
/**
 * A dialogue line typed out letter by letter at the pace the NPC babbles it (audio/Babble, the playtest of 2026-11-14:
 * "add unique voices"): each letter fades in 1/BABBLE_CPS s after the one before.
 */
function typed(line: string): string {
  return [...line].map((ch, i) => `<span class="dlg-ch" style="animation-delay:${(i / BABBLE_CPS).toFixed(3)}s">${ESC[ch] ?? ch}</span>`).join('');
}

/**
 * The keys, on the title and the pause screen: a key and what it does, a row each. (Until 2026-12-29 this was one
 * paragraph of 1,100 characters that named every spell: nobody could read it, and it was the first thing a new player
 * saw. The spells are named on the bar; the bottom hint repeats the keys in play. What no bar tells keeps a row per
 * hero: the grab, the mushroom rise and the ice, what telekinesis does with a click.)
 */
export const CONTROLS: ReadonlyArray<readonly [string, string]> = [
  ['WASD', 'move · SHIFT sprint · R dodge'],
  ['SPACE', 'jump · again to fly (hold to rise) · C dive · X land'],
  ['LEFT CLICK', 'attack · hold for a heavy blow'],
  ['1 – 0', 'pick a spell · SHIFT or ALT + a number: bars two and three'],
  ['RIGHT CLICK', 'hold to aim the spell, release to cast · ESC cancels'],
  ['V', 'freeze time and cut along a line you draw'],
  ['F1 F2 F3', 'switch hero: knight, archer, wizard'],
  ['KNIGHT', 'G grabs a mob: click swings it, G throws it'],
  ['ARCHER', 'hold SPACE: mushrooms lift him · on his ice C dives, X lets go'],
  ['WIZARD', '7 lifts what glows: hold RIGHT CLICK, click throws, release drops'],
  ['E / F', 'talk, loot, open doors · TAB lock on · I bag · J journal'],
  ['ESC', 'pause · hold Q to revive a friend'],
];

/** DOM HUD: action-RPG layout, dark-fantasy skin. Panels (talk, shop, inventory) take the pointer. */
export class Hud {
  private readonly root: HTMLElement;
  private readonly q = <T extends HTMLElement>(sel: string): T => this.root.querySelector(sel) as T;
  private readonly bars = new Map<number, HTMLElement>();
  private readonly banners = new BannerQueue({
    show: (text) => {
      const b = this.q('#hud-banner');
      // A boss intro ("name\ntitle") is a two-line card, each line on one line (the playtest of 2026-11-21).
      const nl = text.indexOf('\n');
      if (nl >= 0) {
        const sub = text.slice(nl + 1);
        b.innerHTML = `<div class="hud-banner-main">${escHtml(text.slice(0, nl))}</div>${sub ? `<div class="hud-banner-sub">${escHtml(sub)}</div>` : ''}`;
        b.classList.add('card');
      } else {
        b.textContent = text;
        b.classList.remove('card');
      }
      b.classList.add('show');
    },
    hide: () => this.q('#hud-banner').classList.remove('show'),
    after: (seconds, fn) => { const id = window.setTimeout(fn, Math.round(seconds * 1000)); return () => window.clearTimeout(id); },
  });
  private readonly numbers = new DamageNumbers<HTMLElement>({
    show: (text, color, style, x, y) => {
      const el = document.createElement('div');
      el.className = style === 'hit' ? 'hud-num' : `hud-num ${style}`;
      el.textContent = text;
      el.style.color = hex(color);
      el.style.left = `${Math.round(x + (Math.random() - 0.5) * 24)}px`;
      el.style.top = `${Math.round(y)}px`;
      // (A comic word leans its own way, one way or the other.)
      if (style === 'bonk') el.style.setProperty('--tilt', `${Math.round((Math.random() - 0.5) * 28)}deg`);
      this.q('#hud-numbers').appendChild(el);
      return el;
    },
    // The pop again: the animation restarts from its first step.
    bump: (el, text) => { el.textContent = text; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; },
    remove: (el) => el.remove(),
    after: (seconds, fn) => { const id = window.setTimeout(fn, Math.round(seconds * 1000)); return () => window.clearTimeout(id); },
    now: () => performance.now() / 1000,
  });
  /** What the HUD last drew (it only touches the DOM when something changed). */
  private interactText: string | null = null;
  /** The lock-on ring (moved every frame while locked, so kept rather than looked up). */
  private lockEl: HTMLElement | null = null;
  private interactShown = false;
  private timerShown = -2;
  private timerLabel = '';
  /** NPCs who already follow you (no Hire button), and the conversation the shop's Back returns to. */
  private readonly hired = new Set<string>();
  private lastNode: { head: { name: string; title: string }; node: DialogueNode } | null = null;
  panel: Panel = 'none';
  private talkNpc: NpcDef | null = null;
  private talkLine = 0;
  private actions: HudActions | null = null;
  private inventory: Inventory | null = null;
  private activeChar: CharacterDef | null = null;
  private companions: string[] = [];
  private onNewGame: (() => void) | null = null;

  constructor(container: HTMLElement) {
    this.root = container;
    container.classList.add('veiled'); // (the title is up from the first frame)
    container.innerHTML = `
      <div class="hud-prompt" id="hud-prompt"><div class="hud-subtitle">A SILENT KINGDOM BEYOND THE FOG</div><div class="hud-wordmark">COBALT REVERIE</div><div class="hud-press" id="hud-press">CLICK TO ENTER THE FOG</div><button type="button" class="hud-new-game" id="hud-new-game" style="display:none">NEW GAME</button><button type="button" class="hud-new-game hud-quality" id="hud-quality">QUALITY: AUTO</button>
        <div class="hud-controls">${CONTROLS.map(([key, does]) => `<div class="hud-key">${key}</div><div class="hud-does">${does}</div>`).join('')}</div></div>
      <div class="hud-boss panel" id="hud-boss"><div class="hud-boss-name" id="hud-boss-name"></div><div class="hud-boss-title" id="hud-boss-title"></div><div class="hud-boss-bar"><div class="hud-boss-fill" id="hud-boss-fill"></div></div><div class="hud-boss-more" id="hud-boss-more"></div></div>
      <div class="hud-shards panel" id="hud-shards"><span class="hud-shard-glyph hud-coin">●</span><span id="hud-shards-n">0</span><span class="hud-shards-pop" id="hud-shards-pop"></span></div>
      <div class="hud-active panel"><div class="hud-name" id="hud-name"></div><div class="hud-title" id="hud-title"></div>
        <div class="hud-hp-wrap"><div class="hud-hp" id="hud-hp"></div><div class="hud-hp-text" id="hud-hp-text"></div></div>
        <div class="hud-stamina-wrap" id="hud-stamina-wrap"><div class="hud-stamina" id="hud-stamina"></div></div>
        <div class="hud-frenzy" id="hud-frenzy"></div></div>
      <div class="hud-party" id="hud-party"></div>
      <div class="hud-companions" id="hud-companions"></div>
      <div class="hud-charge" id="hud-charge"><div class="hud-charge-fill" id="hud-charge-fill"></div></div>
      <div class="hud-interact" id="hud-interact"></div>
      <div class="hud-numbers" id="hud-numbers"></div>
      <div class="hud-crosshair" id="hud-crosshair"></div>
      <div class="hud-spells" id="hud-spells"></div>
      <div class="hud-lock" id="hud-lock">${LOCK_SVG}</div>
      <div class="hud-combo" id="hud-combo"></div>
      <div class="hud-hype" id="hud-hype"></div>
      <div class="hud-toast panel" id="hud-toast"></div>
      <div class="hud-xp" id="hud-xp"><div class="hud-xp-fill" id="hud-xp-fill"></div><span class="hud-xp-pop" id="hud-xp-pop"></span></div>
      <div class="hud-banner" id="hud-banner"></div>
      <div class="hud-curtain" id="hud-curtain"></div>
      <div class="hud-hint">LMB attack (hold: heavy) · 1-0 spell (SHIFT: page 2, ALT: page 3) · hold RMB aim, release cast · V cleave · G grab · R dodge · TAB lock · E/F interact · I bag · F1-F3 hero</div>
      <div class="hud-quests" id="hud-quests"></div>
      <div class="hud-timer panel" id="hud-timer"><div class="hud-timer-label" id="hud-timer-label"></div><div class="hud-timer-time" id="hud-timer-time"></div></div>
      <div class="hud-panel panel" id="hud-dialog"></div>
      <div class="hud-cinema" id="hud-cinema"><div class="cine-bar top"></div><div class="cine-bar bottom"></div><div class="cine-title" id="hud-cine-title"></div><div class="cine-sub"><div class="cine-who" id="hud-cine-who"></div><div class="cine-line" id="hud-cine-line"></div></div></div>`;
    this.q('#hud-new-game')?.addEventListener?.('click', (e) => { e.stopPropagation(); this.onNewGame?.(); });
    this.q('#hud-quality')?.addEventListener?.('click', (e) => { e.stopPropagation(); this.onQuality?.(); });
  }

  private onQuality: (() => void) | null = null;

  /** The pause screen's Quality button (Auto / High / Low, core/Quality): clicked, it calls `fn`. */
  setOnQuality(fn: () => void): void {
    this.onQuality = fn;
  }

  /** Names the Quality mode on its button, and what Auto has picked. */
  setQuality(mode: string, level: string): void {
    const el = this.q('#hud-quality');
    if (el) el.textContent = `QUALITY: ${mode.toUpperCase()}${mode === 'auto' ? ` (${level.toUpperCase()})` : ''}`;
  }

  /** Same handler as KeyN on the title screen. */
  setOnNewGame(fn: () => void): void {
    this.onNewGame = fn;
  }

  /** The NEW GAME button's words: armed (NewGameGuard), it asks for the second click. */
  newGameArmed(on: boolean): void {
    const b = this.q('#hud-new-game');
    if (b) b.textContent = on ? 'CLICK AGAIN TO ERASE YOUR SAVE' : 'NEW GAME';
  }

  /** Shows the NEW GAME button when a save exists on the title screen. */
  setSavePresent(has: boolean): void {
    this.q('#hud-new-game').style.display = has ? 'block' : 'none';
  }

  // ---------- quests, buffs, the countdown ----------
  /** The quest tracker under the shard counter, and active buffs with their time left (seconds). */
  setQuests(quests: Array<{ title: string; objective: string; main?: boolean }>, buffs: Array<{ name: string; left: number }> = []): void {
    const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    // (The main story, "Who We Were", wears a gold MAIN STORY over its title: v15.)
    const html = quests.map((q) => `<div class="hud-quest panel${q.main ? ' main' : ''}">${q.main ? '<div class="hud-quest-main">MAIN STORY</div>' : ''}<div class="hud-quest-title">${q.title}</div><div class="hud-quest-obj">${q.objective}</div></div>`).join('')
      + buffs.map((b) => `<div class="hud-buff panel">${b.name} <span>${mmss(b.left)}</span></div>`).join('');
    // (Compared with what was last written, not read back from the DOM: this runs every step.)
    if (html === this.questHtml) return;
    this.questHtml = html;
    this.q('#hud-quests').innerHTML = html;
  }

  /** Last value each per-step readout wrote, so unchanged frames touch no DOM. */
  private questHtml = '';
  private readonly shown = new Map<string, string>();
  private changed(key: string, value: string): boolean {
    if (this.shown.get(key) === value) return false;
    this.shown.set(key, value);
    return true;
  }

  /** A countdown in the top-right corner (the frog's dream), or null to hide it. */
  setTimer(seconds: number | null, label = ''): void {
    const s = seconds === null ? -1 : Math.max(0, Math.ceil(seconds));
    if (s === this.timerShown && label === this.timerLabel) return;
    this.timerShown = s;
    this.timerLabel = label;
    const el = this.q('#hud-timer');
    el.style.display = seconds === null ? 'none' : 'block';
    this.root.classList.toggle('timer-on', seconds !== null);
    if (seconds === null) return;
    el.classList.toggle('low', s <= 10);
    this.q('#hud-timer-label').textContent = label;
    this.q('#hud-timer-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  bind(actions: HudActions, inventory: Inventory): void {
    this.actions = actions;
    this.inventory = inventory;
  }

  // ---------- combat readouts ----------
  setHp(value: number, max: number): void {
    max = Math.round(max);
    if (!this.changed('hp', `${Math.round(value)}/${max}`)) return;
    const f = Math.max(0, value / max);
    this.q('#hud-hp').style.width = `${Math.round(f * 100)}%`;
    this.q('#hud-hp-text').textContent = `${Math.round(value)} / ${max}`;
    this.q('#hud-hp').classList.toggle('low', f < 0.3);
  }

  /**
   * The spell bar at the top centre (2026-11-16): the active hero's ten slots on keys 1-0 (seven until round 10), each its code-drawn icon in
   * its colour, the key number, a conic cooldown sweeping off as it comes back; the picked slot (cast with right click)
   * stands out with its name; slot 2, the burst, fills with the energy fighting builds.
   */
  setBar(hero: string, picked: number, cooldowns: number[], ready: boolean[], burst: number): void {
    // (The page the picked slot is on: keys 1-0, the reel moves on Shift+1-0, the new reels' on Alt+1-0.)
    const page = barPage(picked), off = page * BAR_SIZE;
    const slots = (BAR[hero] ?? []).slice(off, off + BAR_SIZE);
    // (In 6-degree steps: the bar is rebuilt at most ~60 times over a cooldown, never every frame.)
    const deg = cooldowns.map((c) => Math.round((c * 360) / 6) * 6);
    const fill = Math.round(burst * 20) * 5;
    if (!this.changed('spells', `${hero}|${picked}|${deg.join(',')}|${ready.join(',')}|${fill}`)) return;
    this.q('#hud-spells').innerHTML = slots.map((s, j) => {
      const i = j + off;
      // (A key with nothing on it yet: an empty socket with its number.)
      if (!s) return `<div class="hud-spell panel empty"><div class="hud-spell-key">${keyLabel(i)}</div></div>`;
      const color = `#${s.color.toString(16).padStart(6, '0')}`;
      const cls = `hud-spell panel${ready[i] ? ' ready' : ''}${i === picked ? ' picked' : ''}`;
      const energy = s.action.kind === 'burst' ? `<div class="hud-spell-fill" style="height:${fill}%"></div>` : '';
      return `<div class="${cls}" style="--spell:${color}" title="${s.name}">${energy}`
        + `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${s.icon}</svg>`
        + `<div class="hud-spell-cd" style="--cd:${deg[i] ?? 0}deg"></div><div class="hud-spell-key">${keyLabel(i)}</div>`
        + `<div class="hud-spell-name">${s.name}</div></div>`;
    }).join('');
  }

  setCharge(fraction: number): void {
    if (!this.changed('charge', `${Math.round(fraction * 100)}`)) return;
    const el = this.q('#hud-charge');
    el.style.opacity = fraction > 0 ? '1' : '0';
    this.q('#hud-charge-fill').style.width = `${Math.round(fraction * 100)}%`;
    el.classList.toggle('full', fraction >= 1);
  }

  setFrenzy(seconds: number): void {
    if (!this.changed('frenzy', `${Math.ceil(seconds)}`)) return;
    const el = this.q('#hud-frenzy');
    el.textContent = seconds > 0 ? `LOTUS FRENZY ${Math.ceil(seconds)}s` : '';
  }

  setShards(n: number): void {
    if (!this.changed('shards', String(n))) return;
    this.q('#hud-shards-n').textContent = String(n);
  }

  shardPop(n: number): void {
    const el = this.q('#hud-shards-pop');
    el.textContent = `+${n}`;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  setBoss(name: string, title: string, fraction: number, visible: boolean): void {
    this.setBosses(visible ? [{ name, title, fraction }] : []);
  }

  /**
   * The boss card: the first boss of the fight big (name, title, bar), each other one in a smaller row under it (the
   * playtest of 2026-11-25: near two bosses, one bar flicked between them). Empty hides it.
   */
  setBosses(list: ReadonlyArray<{ name: string; title: string; fraction: number }>): void {
    const pct = (f: number): number => Math.round(Math.min(1, Math.max(0, f)) * 100);
    const el = this.q('#hud-boss');
    el.style.display = list.length ? 'block' : 'none';
    if (!list.length) return;
    const [first, ...rest] = list;
    this.q('#hud-boss-name').textContent = first.name;
    this.q('#hud-boss-title').textContent = first.title;
    this.q('#hud-boss-fill').style.width = `${pct(first.fraction)}%`;
    const more = rest.map((b) => `<div class="hud-boss-row"><div class="hud-boss-row-name">${b.name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div><div class="hud-boss-bar"><div class="hud-boss-fill" style="width:${pct(b.fraction)}%"></div></div></div>`).join('');
    if (this.changed('boss-more', more)) this.q('#hud-boss-more').innerHTML = more;
  }

  setInteract(text: string | null): void {
    const show = !!text && this.panel === 'none';
    if (text === this.interactText && show === this.interactShown) return;
    this.interactText = text;
    this.interactShown = show;
    const el = this.q('#hud-interact');
    el.style.display = show ? 'block' : 'none';
    if (text) el.innerHTML = `<span class="key">F</span> ${text}`;
  }

  /** A mob's bar over its head; a `boss` in the fight gets a BOSS tag (the playtest of 2026-11-25: who is the boss?). */
  enemyBar(id: number, name: string, x: number, y: number, fraction: number, auraColor: number | null, visible: boolean, auraElement: Element | null = null, boss = false): void {
    let el = this.bars.get(id);
    if (!el) {
      el = document.createElement('div');
      el.className = boss ? 'hud-enemy boss' : 'hud-enemy';
      el.innerHTML = `${boss ? '<div class="hud-enemy-tag">BOSS</div>' : ''}<div class="hud-enemy-name"></div><div class="hud-enemy-bar"><div class="hud-enemy-fill"></div></div><div class="hud-enemy-aura"></div>`;
      // (First in the HUD, so every panel, number and reticle after it draws over it.)
      this.root.insertBefore(el, this.root.firstChild);
      this.bars.set(id, el);
    }
    el.style.display = visible ? 'block' : 'none';
    if (!visible) return;
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    (el.querySelector('.hud-enemy-name') as HTMLElement).textContent = name;
    (el.querySelector('.hud-enemy-fill') as HTMLElement).style.width = `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%`;
    const aura = el.querySelector('.hud-enemy-aura') as HTMLElement;
    aura.style.display = auraColor === null ? 'none' : 'block';
    if (auraColor !== null && auraElement !== null && aura.dataset.el !== auraElement) {
      aura.dataset.el = auraElement;
      aura.innerHTML = glyph(auraElement, hex(auraColor), 14);
    }
  }

  removeEnemyBar(id: number): void {
    const el = this.bars.get(id);
    if (el) { el.remove(); this.bars.delete(id); }
  }

  /**
   * A number (or a word) over a hit at (x, y) on screen. Hits on the same `targetId` within 0.25 s join one number
   * ("312 ×2"); a `crit` is bigger, moon-white, and pops once (see DamageNumbers).
   */
  damageNumber(x: number, y: number, value: number | string, color: number, big: boolean, targetId: number | null = null, crit = false): void {
    this.numbers.push(value, color, x, y, { big, crit, target: targetId });
  }

  /** The combo counter over the hero card ("×3"), shown from the second hit in a row; each new count pops it. */
  setCombo(count: number): void {
    if (!this.changed('combo', String(count))) return;
    const el = this.q('#hud-combo');
    el.classList.toggle('show', count >= 2);
    if (count < 2) return;
    el.textContent = `×${count}`;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  /** The 2 px moon dot in the middle of the screen, only while attacking or aiming. */
  setCrosshair(on: boolean): void {
    if (!this.changed('crosshair', on ? '1' : '0')) return;
    this.q('#hud-crosshair').classList.toggle('show', on);
  }

  /** The lock-on rune ring over the locked target, at (x, y) on screen (projected like the enemy bars; every frame). */
  lockMarker(x: number, y: number, visible: boolean): void {
    const shown = this.changed('lock', visible ? '1' : '0');
    if (!visible && !shown) return;
    const el = (this.lockEl ??= this.q('#hud-lock'));
    if (shown) el.style.display = visible ? 'block' : 'none';
    if (visible) el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  /**
   * A flashback (v15, "Who We Were"): the letterbox closed in by `bars` (0..1), the speaker and the line under it, and the
   * memory's title card over it. `cinema(0, null, null)` clears it all.
   */
  cinema(bars: number, line: { who: string; text: string } | null, title: string | null): void {
    const el = this.q('#hud-cinema');
    if (!el) return;
    el.classList.toggle('on', bars > 0 || !!line || !!title);
    const st = el.style as CSSStyleDeclaration & Record<string, string>;
    if (typeof st.setProperty === 'function') st.setProperty('--bars', String(bars)); else st['--bars'] = String(bars);
    const who = this.q('#hud-cine-who'), text = this.q('#hud-cine-line'), card = this.q('#hud-cine-title');
    if (who) who.textContent = line?.who ?? '';
    if (text) text.textContent = line?.text ?? '';
    if (card) { card.textContent = title ?? ''; card.classList.toggle('show', !!title); }
  }

  /** A moment of black that fades away (a door or a portal: the jump to the other side happens behind it). */
  curtain(): void {
    const c = this.q('#hud-curtain');
    c.classList.remove('lift');
    c.classList.add('down');
    void c.offsetWidth;
    c.classList.remove('down');
    c.classList.add('lift');
  }

  flashDamage(): void {
    this.root.classList.add('hurt');
    window.setTimeout(() => this.root.classList.remove('hurt'), 160);
  }

  /** The hype man's callout (game/Hype.ts: a combo tier, a multi-kill, an overkill quip), popped beside the combo. */
  hype(text: string, tier: number): void {
    const el = this.q('#hud-hype');
    el.textContent = text;
    for (let t = 1; t <= 6; t++) el.classList.remove(`tier-${t}`);
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add(`tier-${Math.max(1, Math.min(6, Math.round(tier)))}`);
    el.classList.add('show');
  }

  private toasts: Array<{ title: string; quip: string }> = [];
  private toastTimer = 0;

  /** A silly title earned (game/Hype.ts Titles): a toast for four seconds; titles earned together wait their turn. */
  titleEarned(title: string, quip: string): void {
    this.toasts.push({ title, quip });
    if (!this.toastTimer) this.nextToast();
  }

  private nextToast(): void {
    const el = this.q('#hud-toast');
    const t = this.toasts.shift();
    if (!t) { this.toastTimer = 0; return; }
    el.innerHTML = `<div class="hud-toast-head">Title earned</div><div class="hud-toast-name">${t.title}</div><div class="hud-toast-quip">${t.quip}</div>`;
    el.classList.add('show');
    this.toastTimer = window.setTimeout(() => {
      el.classList.remove('show');
      this.toastTimer = window.setTimeout(() => this.nextToast(), 400);
    }, 4000);
  }

  private xpSum = 0;
  private xpAt = -1e9;
  private xpTimer: ReturnType<typeof setTimeout> | null = null;
  /** "+N XP" over the bar, and the bar flares; gains within 1 s of the last add up (the pop is still showing), later ones start afresh. */
  xpPop(n: number): void {
    if (!(n > 0)) return;
    const t = Date.now();
    this.xpSum = t - this.xpAt < 1000 ? this.xpSum + n : n;
    this.xpAt = t;
    const el = this.q('#hud-xp-pop');
    const bar = this.q('#hud-xp');
    el.textContent = `+${Math.round(this.xpSum)} XP`;
    el.classList.remove('show');
    bar.classList.remove('gain');
    void el.offsetWidth;
    el.classList.add('show');
    bar.classList.add('gain');
    if (this.xpTimer) clearTimeout(this.xpTimer);
    this.xpTimer = setTimeout(() => { bar.classList.remove('gain'); this.xpTimer = null; }, 1200);
  }

  /** The experience bar under the hero card (0..1 of the way to the next level). */
  setXp(fraction: number): void {
    this.q('#hud-xp-fill').style.width = `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`;
  }

  /** A line across the screen for `seconds` (2.2 by default); later calls wait their turn, a higher `priority` cuts in (see BannerQueue). */
  announce(text: string, opts: BannerOpts = {}): void {
    this.banners.push(text, opts);
  }

  /** A boss's first sight: its name big, its title small under it, on the banner (3 s, cuts in). */
  bossIntro(name: string, title: string): void {
    this.banners.push(`${name}\n${title}`, { seconds: 3, priority: 2 });
  }

  /** The portraits (F1 F2 F3). `down` marks the fallen (0 HP): dimmed, a blood-red name, not switchable. */
  setParty(defs: readonly CharacterDef[], activeIndex: number, down: readonly boolean[] = [], level = 1): void {
    this.q('#hud-party').innerHTML = defs
      .map((d, i) => `<div class="hud-portrait panel${i === activeIndex ? ' active' : ''}${down[i] ? ' down' : ''}" style="--el:${hex(ELEMENT_COLOR[d.element])}">
        <div class="hud-portrait-key">F${i + 1}</div><div class="hud-portrait-glyph">${glyph(d.element, hex(ELEMENT_COLOR[d.element]), 22)}</div><div class="hud-portrait-name">${d.name}</div><div class="hud-portrait-lv">Lv ${level}</div></div>`)
      .join('');
    const d = defs[activeIndex];
    this.activeChar = d;
    this.q('#hud-name').innerHTML = `${glyph(d.element, hex(ELEMENT_COLOR[d.element]), 18)} ${d.name}`;
    this.q('#hud-name').style.color = hex(ELEMENT_COLOR[d.element]);
    this.q('#hud-title').textContent = d.title;
  }

  /** The journal (J): every quest, finished ones dimmed. */
  journal(entries: Array<{ title: string; objective: string; done: boolean; kind?: string }>, memories: Array<{ id: string; title: string; hero: string; gist: string; back: boolean }> = []): void {
    this.open('talk');
    const rows = entries.map((e) => `<div class="hud-quest${e.done ? ' done' : ''}${e.kind === 'main' ? ' main' : ''}">${e.kind === 'main' ? '<div class="hud-quest-main">MAIN STORY</div>' : ''}<div class="hud-quest-title">${e.title}</div><div class="hud-quest-obj">${e.objective}</div></div>`).join('') || '<div class="empty">No quests yet.</div>';
    // "Who We Were" (v15): the memories won back, each with a Replay; the rest still lost, unnamed.
    const back = memories.filter((m) => m.back).length;
    const mem = memories.length ? `<div class="jr-mem-head">Memories ${back}/${memories.length}</div>` + memories.map((m) => m.back
      ? `<div class="jr-mem"><div><div class="jr-mem-title">${m.title}</div><div class="jr-mem-gist">${m.hero}: ${m.gist}</div></div><button data-act="replay" data-replay="${m.id}">Replay</button></div>`
      : `<div class="jr-mem lost"><div class="jr-mem-title">A lost memory</div><div class="jr-mem-gist">${m.hero}</div></div>`).join('') : '';
    const el = this.q('#hud-dialog');
    el.innerHTML = `<div class="dlg-head"><div class="dlg-name">Journal</div><div class="dlg-title">Who We Were</div></div><div class="dlg-line">${rows}${mem}</div><div class="dlg-buttons"><button data-act="close">Close</button></div>`;
    this.wire(el, (act, b) => {
      if (act === 'replay') { const id = b.dataset.replay; this.actions!.onClose(); if (id) this.actions!.onReplay?.(id); return; }
      this.actions!.onClose();
    });
  }

  /** A companion sent home: their Hire button comes back. */
  unhire(id: string): void {
    this.hired.delete(id);
  }

  setCompanions(names: string[]): void {
    if (names.join('|') === this.companions.join('|')) return;
    this.companions = names;
    this.q('#hud-companions').innerHTML = names.map((n) => `<div class="hud-comp panel">⚔ ${n}</div>`).join('');
  }

  setStamina(value: number, max: number): void {
    const f = value / max;
    this.q('#hud-stamina').style.width = `${Math.round(f * 100)}%`;
    this.q('#hud-stamina-wrap').style.opacity = f < 0.999 ? '1' : '0';
  }

  /** The title screen's call to action. */
  setPress(text: string): void {
    this.q('#hud-press').textContent = text;
  }

  setLocked(locked: boolean): void {
    // The veil: the title, and the same screen as the pause. Nothing of the HUD shows under it (hud.css): the map, the
    // bars and the hint ran through the wordmark and the keys. A panel is no veil; the HUD stays behind it, dimmed.
    const veil = !locked && this.panel === 'none';
    this.q('#hud-prompt').style.display = veil ? 'flex' : 'none';
    this.root.classList.toggle('locked', locked);
    this.root.classList.toggle('veiled', veil);
  }

  // ---------- panels ----------
  private open(panel: Panel): void {
    this.panel = panel;
    const el = this.q('#hud-dialog');
    el.style.display = panel === 'none' ? 'none' : 'block';
    this.root.classList.toggle('panel-open', panel !== 'none');
  }

  close(): void {
    this.open('none');
    this.talkNpc = null;
    this.lastNode = null;
  }

  /** The number keys pick a conversation's answers (1 = the first). */
  pickChoice(n: number): boolean {
    if (this.panel !== 'talk') return false;
    const b = this.q('#hud-dialog').querySelector<HTMLButtonElement>(`button[data-act="c${n - 1}"]`);
    if (!b) return false;
    b.click();
    return true;
  }

  talk(npc: NpcDef): void {
    this.talkNpc = npc;
    this.talkLine = 0;
    this.lastNode = null;
    this.open('talk');
    this.renderTalk();
  }

  private renderTalk(): void {
    const npc = this.talkNpc!;
    const el = this.q('#hud-dialog');
    const buttons: string[] = [];
    if (this.talkLine < npc.lines.length - 1) buttons.push(`<button data-act="next">Next</button>`);
    if (npc.shop) buttons.push(`<button data-act="shop">Trade</button>`);
    if (npc.hire && !this.hired.has(npc.id)) buttons.push(`<button data-act="hire">Hire · ● ${npc.hire.cost}</button>`);
    buttons.push(`<button data-act="close">Leave</button>`);
    el.innerHTML = `<div class="dlg-head"><div class="dlg-name">${npc.name}</div><div class="dlg-title">${npc.title}</div></div>
      <div class="dlg-line">“${npc.lines[this.talkLine]}”</div>
      <div class="dlg-buttons">${buttons.join('')}</div>`;
    this.wire(el, (act) => {
      if (act === 'next') { this.talkLine++; this.renderTalk(); }
      else if (act === 'shop') this.renderShop();
      else if (act === 'hire') {
        const r = this.actions!.onHire(npc);
        if (r === 'ok') this.hired.add(npc.id);
        this.renderTalkResult(r === 'ok' ? '“Lead on. I follow.”' : r === 'full' ? '“You already have three at your back. Come for me another time.”' : '“Come back when your purse is heavier.”');
      }
      else this.actions!.onClose();
    });
  }

  /**
   * A conversation with choices (game/Dialogue). `head` names the speaker (an NPC def, so Trade and its ordinary
   * lines are reachable). `onLine` runs as each line opens (its voice).
   */
  dialogue(head: NpcDef | { name: string; title: string }, node: DialogueNode, onLine?: (node: DialogueNode) => void): void {
    this.talkNpc = 'lines' in head ? head : null;
    this.open('talk');
    this.renderNode(head, node, onLine);
  }

  private renderNode(head: { name: string; title: string }, node: DialogueNode, onLine?: (node: DialogueNode) => void): void {
    onLine?.(node);
    this.lastNode = { head, node };
    const el = this.q('#hud-dialog');
    const lineNorm = node.line.replace(/\s+/g, ' ').trim().toLowerCase();
    const choices = node.choices.map((c) => {
      const label = c.label.replace(/\s+/g, ' ').trim();
      // Never show a hub button that repeats the NPC's own line.
      if (label && lineNorm.startsWith(label.toLowerCase())) return { ...c, label: '…' };
      return c;
    });
    el.innerHTML = `<div class="dlg-head"><div class="dlg-name">${head.name}</div><div class="dlg-title">${head.title}</div></div>
      <div class="dlg-line">“${typed(node.line)}”</div>
      <div class="dlg-choices">${choices.map((c, i) => `<button data-act="c${i}"><span class="dlg-choice-n">${i + 1}</span>${c.label}</button>`).join('')}</div>`;
    this.wire(el, (act) => {
      const choice = node.choices[Number(act.slice(1))];
      const step = choice?.run ? choice.run() : 'close';
      if (step === 'close') this.actions!.onClose();
      else if (step === 'trade' && this.talkNpc) this.renderShop();
      else if (typeof step === 'object') this.renderNode(head, step, onLine);
      else this.actions!.onClose();
    });
  }

  private renderTalkResult(line: string): void {
    const npc = this.talkNpc!;
    const el = this.q('#hud-dialog');
    el.innerHTML = `<div class="dlg-head"><div class="dlg-name">${npc.name}</div><div class="dlg-title">${npc.title}</div></div>
      <div class="dlg-line">${line}</div><div class="dlg-buttons"><button data-act="close">Leave</button></div>`;
    this.wire(el, () => this.actions!.onClose());
  }

  private renderShop(): void {
    const npc = this.talkNpc!;
    const inv = this.inventory!;
    this.open('shop');
    const el = this.q('#hud-dialog');
    const buy = (npc.shop ?? []).map((s) => {
      const d = ITEMS[s.itemId];
      return `<div class="row"><span class="item r${d.rarity}">${d.name}</span><span class="desc">${d.desc}</span><button data-act="buy" data-id="${s.itemId}" data-price="${s.price}" ${inv.shards < s.price ? 'disabled' : ''}>Buy ● ${s.price}</button></div>`;
    }).join('');
    // (Quest keys are never for sale.)
    const sell = inv.entries.filter((e) => !e.equippedBy && ITEMS[e.itemId].kind !== 'key').map((e) => {
      const d = ITEMS[e.itemId];
      return `<div class="row"><span class="item r${d.rarity}">${d.name}${e.count > 1 ? ` ×${e.count}` : ''}</span><span class="desc">${RARITY_NAME[d.rarity]}</span><button data-act="sell" data-uid="${e.uid}">Sell ● ${d.value}</button></div>`;
    }).join('') || '<div class="empty">Nothing to sell.</div>';
    el.innerHTML = `<div class="dlg-head"><div class="dlg-name">${npc.name}</div><div class="dlg-title">Trade · you have ● ${inv.shards}</div></div>
      <div class="shop-cols"><div><div class="col-title">Buy</div>${buy}</div><div><div class="col-title">Sell</div>${sell}</div></div>
      <div class="dlg-buttons"><button data-act="back">Back</button><button data-act="close">Leave</button></div>`;
    this.wire(el, (act, b) => {
      if (act === 'buy') { if (this.actions!.onBuy(b.dataset.id!, Number(b.dataset.price))) this.renderShop(); }
      else if (act === 'sell') { this.actions!.onSell(Number(b.dataset.uid), 1); this.renderShop(); }
      // Back to where the conversation was (its choices), or to the NPC's ordinary lines.
      else if (act === 'back') { this.open('talk'); if (this.lastNode) this.renderNode(this.lastNode.head, this.lastNode.node); else this.renderTalk(); }
      else this.actions!.onClose();
    });
  }

  inventoryPanel(): void {
    this.open('inventory');
    this.renderInventory();
  }

  private renderInventory(): void {
    const inv = this.inventory!;
    const me = this.activeChar!;
    const heroName = (id: string) => ROSTER.find((c) => c.id === id)?.name ?? id;
    const el = this.q('#hud-dialog');
    const groups: Record<string, string[]> = { weapon: [], consumable: [], charm: [], head: [], key: [], material: [] };
    for (const e of inv.entries) {
      const d = ITEMS[e.itemId];
      const stats = d.atk ? `+${d.atk} ATK${d.element ? ` · ${d.element}` : ''} · ${d.weaponClass}` : d.heal ? `heals ${d.heal}` : d.dmgMult ? `+${Math.round((d.dmgMult - 1) * 100)}% damage` : RARITY_NAME[d.rarity];
      let btn = '';
      if (d.kind === 'weapon') btn = e.equippedBy ? `<span class="tag">equipped by ${heroName(e.equippedBy)}</span>` : `<button data-act="equip" data-uid="${e.uid}" ${canWield(me.weapon, d.weaponClass) ? '' : 'disabled'}>Equip on ${me.name}</button>`;
      else if (d.kind === 'consumable') btn = `<button data-act="use" data-uid="${e.uid}">Use</button>`;
      else if (d.kind === 'charm') btn = e.charmOf ? `<span class="tag">worn by ${heroName(e.charmOf)}</span>${e.charmOf === me.id ? `<button class="ghost" data-act="charm" data-uid="${e.uid}">Take off</button>` : ''}` : `<button data-act="charm" data-uid="${e.uid}">Wear</button>`;
      else if (d.kind === 'head') btn = e.headOf ? `<span class="tag">worn by ${heroName(e.headOf)}</span>${e.headOf === me.id ? `<button class="ghost" data-act="head" data-uid="${e.uid}">Take off</button>` : ''}` : `<button data-act="head" data-uid="${e.uid}">Wear</button>`;
      if (!e.equippedBy && !e.charmOf && !e.headOf && d.kind !== 'key') btn += `<button class="ghost" data-act="drop" data-uid="${e.uid}">Drop</button>`;
      groups[d.kind].push(`<div class="row"><span class="item r${d.rarity}">${d.name}${e.count > 1 ? ` ×${e.count}` : ''}</span><span class="desc">${stats}</span><span class="btns">${btn}</span></div>`);
    }
    const section = (title: string, rows: string[]) => rows.length ? `<div class="col-title">${title}</div>${rows.join('')}` : '';
    el.innerHTML = `<div class="dlg-head"><div class="dlg-name">Satchel</div><div class="dlg-title">● ${inv.shards} Gold Coins · ${me.name} wields a ${me.weapon}</div></div>
      <div class="inv-list">${section('Weapons', groups.weapon)}${section('Consumables', groups.consumable)}${section('Charms', groups.charm)}${section('Headwear', groups.head)}${section('Keys', groups.key)}${section('Materials', groups.material)}${inv.entries.length ? '' : '<div class="empty">Empty. The fog owes you nothing yet.</div>'}</div>
      <div class="dlg-buttons"><button data-act="close">Close (I)</button></div>`;
    this.wire(el, (act, b) => {
      if (act === 'equip') { this.actions!.onEquip(Number(b.dataset.uid)); this.renderInventory(); }
      else if (act === 'charm') { this.actions!.onCharm(Number(b.dataset.uid)); this.renderInventory(); }
      else if (act === 'head') { this.actions!.onHead?.(Number(b.dataset.uid)); this.renderInventory(); }
      else if (act === 'use') { this.actions!.onUse(Number(b.dataset.uid)); this.renderInventory(); }
      else if (act === 'drop') { this.actions!.onDrop(Number(b.dataset.uid)); this.renderInventory(); }
      else this.actions!.onClose();
    });
  }

  /** The ending: a stepped scroll of lines, then Continue. */
  credits(lines: readonly string[], button: string, onContinue: () => void): void {
    this.root.querySelector('#hud-credits')?.remove();
    const el = document.createElement('div');
    el.id = 'hud-credits';
    el.innerHTML = lines.map((l) => `<p>${l}</p>`).join('') + `<button type="button">${button}</button>`;
    el.querySelector('button')!.addEventListener('click', () => { el.remove(); onContinue(); });
    this.root.append(el);
  }

  private wire(el: HTMLElement, handler: (act: string, button: HTMLButtonElement) => void): void {
    el.querySelectorAll<HTMLButtonElement>('button[data-act]').forEach((b) => {
      b.addEventListener('click', (ev) => { ev.stopPropagation(); handler(b.dataset.act!, b); });
    });
  }
}
