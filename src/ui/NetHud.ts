/**
 * The multiplayer layer of the HUD: the lobby (host or join by room code, the four slots, heroes, mode and arena
 * votes, teams, ready, start), the session badge, name tags over friends, the kill feed, the match score and clock,
 * the 3-2-1, announcer callouts, the death screen, hit markers, the storm's edge, the Tab scoreboard, toasts, chat
 * and the podium. Plain DOM over the game. Anything another player typed (names, chat) goes in as text, never HTML.
 */
import './net.css';
import { Vector3, type PerspectiveCamera } from 'three';
import { ARENAS, ARENA_ORDER } from '../data/arenas';
import { ROSTER } from '../characters/roster';
import { MODE_NAMES, TEAM_COLORS, TEAM_NAMES, type ArenaId, type GameMode } from '../net/Protocol';
import type { Member } from '../net/Session';
import type { Award } from '../net/Match';

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export interface LobbyView {
  stage: 'home' | 'connecting' | 'lobby';
  code: string;
  isHost: boolean;
  members: Member[];
  mySlot: number;
  mode: GameMode;
  canStart: boolean;
  rank: { rank: number; tier: string; toNext: number };
  error: string;
  name: string;
}

export interface TagView { x: number; y: number; z: number; name: string; color: number; hp: number; max: number; rank?: number; bounty?: boolean; down?: boolean; show: boolean }

export interface MatchView { mode: GameMode; line: string; clock: string }

export interface BoardRow { name: string; color: number; cells: Array<string | number> }

export interface PodiumView {
  title: string;
  places: Array<{ name: string; color: number; line: string }>;
  awards: Array<Award & { name: string; color: number }>;
  xp: { gained: number; rank: number; tier: string; toNext: number; unlocked: string[] } | null;
  host: boolean;
  votes: string;
}

export class NetHud {
  readonly root = el('div');
  private readonly lobby = el('div', 'nh-lobby');
  private readonly card = el('div', 'nh-lobby-card panel');
  private readonly badgeEl = el('div', 'nh-badge panel');
  private readonly tagLayer = el('div');
  private readonly tagEls: HTMLDivElement[] = [];
  private readonly matchEl = el('div', 'nh-match');
  private readonly scoreEl = el('div', 'nh-score');
  private readonly clockEl = el('div', 'nh-clock');
  private readonly countEl = el('div', 'nh-count');
  private readonly callEl = el('div', 'nh-call');
  private readonly feedEl = el('div', 'nh-feed');
  private readonly deathEl = el('div', 'nh-death');
  private readonly hitEl = el('div', 'nh-hitmark');
  private readonly stormEl = el('div', 'nh-storm');
  private readonly boardEl = el('div', 'nh-board panel');
  private readonly toastsEl = el('div', 'nh-toasts');
  private readonly chatEl = el('div', 'nh-chat');
  private readonly chatIn = el('input');
  private readonly podiumEl = el('div', 'nh-podium');
  private callTimer = 0;
  private readonly v = new Vector3();
  private lastLobby = '';
  private lastPodium = '';
  private nameDraft = '';
  private codeDraft = '';

  onHost?: (name: string) => void;
  onJoin?: (code: string, name: string) => void;
  onLeave?: () => void;
  onStart?: () => void;
  onMode?: (m: GameMode) => void;
  onArena?: (a: ArenaId) => void;
  onHero?: (h: number) => void;
  onReady?: (on: boolean) => void;
  onTeam?: (slot: number, team: 0 | 1) => void;
  onKick?: (slot: number) => void;
  onCopy?: () => void;
  onClose?: () => void;
  onChat?: (text: string) => void;
  onRematch?: () => void;
  onToLobby?: () => void;

  constructor(private readonly camera: PerspectiveCamera) {
    this.root.id = 'net-hud';
    this.lobby.appendChild(this.card);
    this.matchEl.append(this.scoreEl, this.clockEl);
    this.chatIn.maxLength = 80;
    this.chatIn.placeholder = 'Say something (Enter to send, Esc to close)';
    this.chatEl.appendChild(this.chatIn);
    this.chatIn.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = this.chatIn.value.trim(); if (t) this.onChat?.(t); this.closeChat(); }
      else if (e.key === 'Escape') this.closeChat();
    });
    this.root.append(this.stormEl, this.tagLayer, this.badgeEl, this.matchEl, this.countEl, this.callEl, this.feedEl, this.deathEl, this.hitEl, this.boardEl, this.toastsEl, this.chatEl, this.podiumEl, this.lobby);
    document.body.appendChild(this.root);
    // The way in, on the title screen beside NEW GAME and QUALITY.
    const prompt = document.getElementById('hud-prompt');
    const quality = document.getElementById('hud-quality');
    if (prompt) {
      const b = el('button', 'hud-new-game hud-friends', 'PLAY WITH FRIENDS');
      b.type = 'button';
      b.addEventListener('click', (e) => { e.stopPropagation(); this.openLobby(); });
      if (quality?.nextSibling) prompt.insertBefore(b, quality.nextSibling); else prompt.appendChild(b);
    }
  }

  get lobbyOpen(): boolean { return this.lobby.classList.contains('open'); }
  get chatOpen(): boolean { return this.chatEl.classList.contains('on'); }

  openLobby(): void {
    this.lobby.classList.add('open');
    this.lastLobby = '';
    if (document.pointerLockElement) document.exitPointerLock();
  }

  closeLobby(): void {
    this.lobby.classList.remove('open');
    this.onClose?.();
  }

  // ---- lobby ----
  renderLobby(v: LobbyView): void {
    const key = JSON.stringify(v);
    if (key === this.lastLobby || !this.lobbyOpen) return;
    // (Don't rebuild under someone typing.)
    const focused = document.activeElement;
    if (focused instanceof HTMLInputElement && this.card.contains(focused) && v.stage === 'home') { this.lastLobby = ''; }
    this.lastLobby = key;
    const c = this.card;
    const keepName = (c.querySelector('input.name') as HTMLInputElement | null)?.value;
    const keepCode = (c.querySelector('input.code') as HTMLInputElement | null)?.value;
    if (keepName !== undefined) this.nameDraft = keepName;
    if (keepCode !== undefined) this.codeDraft = keepCode;
    c.replaceChildren();
    c.append(el('div', 'nh-h1', 'PLAY WITH FRIENDS'), el('div', 'nh-sub', 'Co-op adventure · Free-for-all · 2v2 rounds · up to 4 players'));
    c.append(el('div', 'nh-rankline', `Arena rank ${v.rank.rank} · ${v.rank.tier} · ${Math.round(v.rank.toNext * 100)}% to next`));
    if (v.stage === 'home') {
      const name = el('input', 'nh-input name');
      name.value = this.nameDraft || v.name;
      name.maxLength = 16;
      name.placeholder = 'Your name';
      const rowN = el('div', 'nh-row');
      rowN.append(el('span', 'nh-label', 'NAME'), name);
      const host = el('button', 'nh-btn hot', 'HOST A ROOM');
      host.addEventListener('click', () => this.onHost?.(name.value.trim() || v.name));
      const code = el('input', 'nh-input code');
      code.maxLength = 7;
      code.placeholder = 'CODE';
      code.value = this.codeDraft || v.code;
      code.addEventListener('input', () => { code.value = code.value.toUpperCase(); });
      const join = el('button', 'nh-btn', 'JOIN');
      const doJoin = () => this.onJoin?.(code.value, name.value.trim() || v.name);
      join.addEventListener('click', doJoin);
      code.addEventListener('keydown', (e) => { if (e.key === 'Enter') doJoin(); });
      const rowH = el('div', 'nh-row'); rowH.append(host);
      const rowJ = el('div', 'nh-row'); rowJ.append(el('span', 'nh-label', 'OR JOIN'), code, join);
      c.append(rowN, rowH, rowJ, el('div', 'nh-err', v.error));
      const back = el('button', 'nh-btn', 'BACK');
      back.addEventListener('click', () => this.closeLobby());
      const rowB = el('div', 'nh-row'); rowB.append(back);
      c.append(rowB);
      return;
    }
    if (v.stage === 'connecting') {
      c.append(el('div', 'nh-sub', 'Connecting…'), el('div', 'nh-err', v.error));
      const cancel = el('button', 'nh-btn', 'CANCEL');
      cancel.addEventListener('click', () => this.onLeave?.());
      const r = el('div', 'nh-row'); r.append(cancel); c.append(r);
      return;
    }
    // In the lobby.
    c.append(el('div', 'nh-label', 'ROOM CODE'), el('div', 'nh-code', v.code));
    const rowC = el('div', 'nh-row');
    const copy = el('button', 'nh-btn', 'COPY INVITE LINK');
    copy.addEventListener('click', () => { this.onCopy?.(); copy.textContent = 'COPIED'; });
    rowC.append(copy);
    c.append(rowC);
    // Mode.
    c.append(el('div', 'nh-label', v.isHost ? 'MODE' : 'MODE (THE HOST PICKS)'));
    const modes = el('div', 'nh-modes');
    const blurbs: Record<GameMode, string> = {
      coop: 'Explore the kingdom together. Tougher mobs, everyone gets their own loot, revive fallen friends.',
      ffa: 'Everyone for themselves. First to 15 kills. Throw houses at your friends.',
      duo: 'Two teams of two. Last team standing takes the round. First to 4 rounds.',
    };
    for (const m of ['coop', 'ffa', 'duo'] as GameMode[]) {
      const card = el('div', `nh-card${v.mode === m ? ' on' : ''}${v.isHost ? '' : ' locked'}`);
      card.append(el('div', 'nh-card-t', MODE_NAMES[m].toUpperCase()), el('div', 'nh-card-b', blurbs[m]));
      if (v.isHost) card.addEventListener('click', () => this.onMode?.(m));
      modes.appendChild(card);
    }
    c.append(modes);
    if (v.mode !== 'coop') {
      c.append(el('div', 'nh-label', 'ARENA (VOTE)'));
      const arenas = el('div', 'nh-arenas');
      const me = v.members.find((m) => m.slot === v.mySlot);
      for (const id of ARENA_ORDER) {
        const a = ARENAS[id];
        const votes = v.members.filter((m) => m.vote === id).length;
        const card = el('div', `nh-card${me?.vote === id ? ' on' : ''}`);
        card.append(el('div', 'nh-card-t', a.name.toUpperCase()), el('div', 'nh-card-b', a.blurb), el('div', 'nh-votes', votes ? `${votes} vote${votes > 1 ? 's' : ''}` : ''));
        card.addEventListener('click', () => this.onArena?.(id));
        arenas.appendChild(card);
      }
      c.append(arenas);
    }
    // Players.
    c.append(el('div', 'nh-label', 'PLAYERS'));
    const slots = el('div', 'nh-slots');
    for (let s = 0; s < 4; s++) {
      const m = v.members.find((x) => x.slot === s);
      if (!m) { slots.appendChild(el('div', 'nh-slot empty', 'WAITING FOR A FRIEND')); continue; }
      const box = el('div', 'nh-slot');
      const nm = el('div', 'nh-slot-name');
      const dot = el('span', 'nh-dot');
      const color = v.mode === 'duo' ? TEAM_COLORS[m.team] : m.color;
      dot.style.color = hex(color);
      nm.append(dot, el('span', '', m.name + (m.slot === v.mySlot ? ' (you)' : '')));
      box.append(nm, el('div', 'nh-slot-meta', `${ROSTER[m.hero]?.name ?? ''} · rank ${m.rank}${m.slot === 0 ? ' · host' : ` · ${m.ping} ms`}${m.ready ? ' · READY' : ''}`));
      if (m.slot === v.mySlot) {
        const heroes = el('div', 'nh-heroes');
        ROSTER.forEach((h, i) => {
          const b = el('button', `nh-btn nh-hero${m.hero === i ? ' on' : ''}`, h.name.replace('Sir ', ''));
          b.addEventListener('click', () => this.onHero?.(i));
          heroes.appendChild(b);
        });
        box.append(heroes);
      }
      if (v.mode === 'duo') {
        const t = el('button', 'nh-btn nh-hero', `TEAM ${TEAM_NAMES[m.team].toUpperCase()}`);
        t.style.color = hex(TEAM_COLORS[m.team]);
        if (v.isHost) t.addEventListener('click', () => this.onTeam?.(m.slot, m.team === 0 ? 1 : 0)); else t.disabled = true;
        box.append(t);
      }
      if (v.isHost && m.slot !== 0) {
        const k = el('button', 'nh-btn nh-hero', 'KICK');
        k.addEventListener('click', () => this.onKick?.(m.slot));
        box.append(k);
      }
      slots.appendChild(box);
    }
    c.append(slots);
    const me = v.members.find((m) => m.slot === v.mySlot);
    const rowA = el('div', 'nh-row');
    if (v.isHost) {
      const start = el('button', 'nh-btn hot', v.members.length < 2 && v.mode !== 'coop' ? 'NEED 2 PLAYERS' : v.canStart ? 'START' : 'WAITING FOR READY');
      start.disabled = !v.canStart || (v.mode !== 'coop' && v.members.length < 2);
      start.addEventListener('click', () => this.onStart?.());
      rowA.append(start);
    } else {
      const ready = el('button', `nh-btn ${me?.ready ? 'on' : 'hot'}`, me?.ready ? 'READY ✓' : 'READY');
      ready.addEventListener('click', () => this.onReady?.(!me?.ready));
      rowA.append(ready);
    }
    const leave = el('button', 'nh-btn', 'LEAVE');
    leave.addEventListener('click', () => this.onLeave?.());
    rowA.append(leave);
    c.append(rowA, el('div', 'nh-err', v.error));
  }

  // ---- in game ----
  badge(text: string | null): void {
    this.badgeEl.classList.toggle('on', !!text);
    if (text && this.badgeEl.textContent !== text) this.badgeEl.textContent = text;
  }

  tags(list: TagView[]): void {
    while (this.tagEls.length < list.length) {
      const d = el('div', 'nh-tag');
      d.append(el('div', 'nh-tag-rank'), el('div', 'nh-tag-name'), el('div', 'nh-tag-bar'));
      (d.children[2] as HTMLElement).appendChild(el('div', 'nh-tag-fill'));
      this.tagLayer.appendChild(d);
      this.tagEls.push(d);
    }
    const w = window.innerWidth, h = window.innerHeight;
    this.tagEls.forEach((d, i) => {
      const t = list[i];
      if (!t || !t.show) { d.style.display = 'none'; return; }
      this.v.set(t.x, t.y + 2.35, t.z).project(this.camera);
      const dist = this.camera.position.distanceTo(this.v.set(t.x, t.y, t.z));
      this.v.set(t.x, t.y + 2.35, t.z).project(this.camera);
      if (this.v.z > 1 || dist > 140) { d.style.display = 'none'; return; }
      d.style.display = 'block';
      d.style.left = `${((this.v.x + 1) / 2) * w}px`;
      d.style.top = `${((1 - this.v.y) / 2) * h}px`;
      d.style.color = hex(t.color);
      d.style.opacity = String(Math.max(0.45, 1 - dist / 160));
      d.classList.toggle('down', !!t.down);
      const rank = d.children[0] as HTMLElement, name = d.children[1] as HTMLElement, fill = (d.children[2] as HTMLElement).firstChild as HTMLElement;
      const rt = t.rank ? `RANK ${t.rank}` : '';
      if (rank.textContent !== rt) rank.textContent = rt;
      const nt = (t.bounty ? '♛ ' : '') + t.name;
      if (name.textContent !== nt) name.textContent = nt;
      fill.style.width = `${Math.max(0, Math.min(100, (t.hp / Math.max(1, t.max)) * 100))}%`;
    });
  }

  match(v: MatchView | null): void {
    this.matchEl.classList.toggle('on', !!v);
    if (!v) return;
    if (this.scoreEl.textContent !== v.line) this.scoreEl.textContent = v.line;
    if (this.clockEl.textContent !== v.clock) this.clockEl.textContent = v.clock;
  }

  countdown(n: string | null): void {
    this.countEl.classList.toggle('on', !!n);
    if (n && this.countEl.textContent !== n) this.countEl.textContent = n;
  }

  call(text: string, sub = ''): void {
    this.callEl.replaceChildren(document.createTextNode(text));
    if (sub) this.callEl.appendChild(el('small', '', sub));
    this.callEl.classList.remove('on');
    void this.callEl.offsetWidth;
    this.callEl.classList.add('on');
    clearTimeout(this.callTimer);
    this.callTimer = window.setTimeout(() => this.callEl.classList.remove('on'), 1900);
  }

  feed(killer: { name: string; color: number } | null, spell: string, victim: { name: string; color: number }): void {
    const row = el('div', 'nh-feed-row');
    if (killer) { const k = el('b', '', killer.name); k.style.color = hex(killer.color); row.append(k); }
    row.append(el('span', 'sp', killer ? spell : `${spell} ·`));
    const v = el('b', '', victim.name);
    v.style.color = hex(victim.color);
    row.append(v);
    this.feedEl.prepend(row);
    while (this.feedEl.children.length > 5) this.feedEl.lastChild?.remove();
    window.setTimeout(() => row.remove(), 7000);
  }

  death(big: string | null, small = ''): void {
    this.deathEl.classList.toggle('on', !!big);
    if (!big) return;
    const key = big + '|' + small;
    if (this.deathEl.dataset.k === key) return;
    this.deathEl.dataset.k = key;
    this.deathEl.replaceChildren(el('div', 'nh-death-big', big), el('div', 'nh-death-small', small));
  }

  hitmark(kill: boolean): void {
    this.hitEl.classList.remove('on', 'kill');
    void this.hitEl.offsetWidth;
    this.hitEl.classList.add('on');
    if (kill) this.hitEl.classList.add('kill');
  }

  storm(on: boolean): void { this.stormEl.classList.toggle('on', on); }

  board(head: string[] | null, rows: BoardRow[] = []): void {
    this.boardEl.classList.toggle('on', !!head);
    if (!head) return;
    const t = el('table');
    const hr = el('tr');
    for (const h of head) hr.appendChild(el('th', '', h));
    t.appendChild(hr);
    for (const r of rows) {
      const tr = el('tr');
      const n = el('td', '', r.name);
      n.style.color = hex(r.color);
      tr.appendChild(n);
      for (const c of r.cells) tr.appendChild(el('td', '', String(c)));
      t.appendChild(tr);
    }
    this.boardEl.replaceChildren(t);
  }

  toast(text: string, color = 0x4f7cff): void {
    const d = el('div', 'nh-toast', text);
    d.style.borderLeftColor = hex(color);
    this.toastsEl.appendChild(d);
    while (this.toastsEl.children.length > 6) this.toastsEl.firstChild?.remove();
    window.setTimeout(() => d.remove(), 6500);
  }

  openChat(): void {
    this.chatEl.classList.add('on');
    this.chatIn.value = '';
    if (document.pointerLockElement) document.exitPointerLock();
    this.chatIn.focus();
  }

  closeChat(): void {
    this.chatEl.classList.remove('on');
    this.chatIn.blur();
  }

  podium(v: PodiumView | null): void {
    this.podiumEl.classList.toggle('on', !!v);
    if (!v) { this.lastPodium = ''; return; }
    const key = JSON.stringify(v);
    if (key === this.lastPodium) return;
    const first = this.lastPodium === '';
    this.lastPodium = key;
    if (first && document.pointerLockElement) document.exitPointerLock();
    const p = this.podiumEl;
    p.replaceChildren(el('div', 'nh-win', v.title));
    const places = el('div', 'nh-places');
    const heights = [150, 110, 80];
    // 2nd, 1st, 3rd.
    for (const i of [1, 0, 2]) {
      const pl = v.places[i];
      if (!pl) continue;
      const box = el('div', 'nh-place');
      const n = el('div', 'nh-place-n', pl.name);
      n.style.color = hex(pl.color);
      const block = el('div', 'nh-place-block', String(i + 1));
      block.style.height = `${heights[i]}px`;
      block.style.borderColor = hex(pl.color);
      box.append(n, el('div', 'nh-place-s', pl.line), block);
      places.appendChild(box);
    }
    p.appendChild(places);
    const aw = el('div', 'nh-awards');
    v.awards.forEach((a, i) => {
      const card = el('div', 'nh-award panel');
      card.style.animationDelay = `${0.3 + i * 0.25}s`;
      const who = el('div', 'nh-award-who', a.name);
      who.style.color = hex(a.color);
      card.append(el('div', 'nh-award-t', a.title.toUpperCase()), who, el('div', 'nh-award-l', a.line));
      aw.appendChild(card);
    });
    p.appendChild(aw);
    if (v.xp) {
      const x = el('div', 'nh-xp');
      x.append(el('div', '', `+${v.xp.gained} arena XP · rank ${v.xp.rank} ${v.xp.tier}`));
      const bar = el('div', 'nh-xp-bar');
      const fill = el('div', 'nh-xp-fill');
      bar.appendChild(fill);
      x.appendChild(bar);
      for (const u of v.xp.unlocked) x.appendChild(el('div', 'nh-unlock', `UNLOCKED: ${u}`));
      p.appendChild(x);
      requestAnimationFrame(() => { fill.style.width = `${Math.round(v.xp!.toNext * 100)}%`; });
    }
    const row = el('div', 'nh-row');
    const again = el('button', 'nh-btn hot', `REMATCH${v.votes ? ` (${v.votes})` : ''}`);
    again.addEventListener('click', () => this.onRematch?.());
    row.append(again);
    if (v.host) {
      const lob = el('button', 'nh-btn', 'BACK TO LOBBY');
      lob.addEventListener('click', () => this.onToLobby?.());
      row.append(lob);
    }
    const leave = el('button', 'nh-btn', 'LEAVE');
    leave.addEventListener('click', () => this.onLeave?.());
    row.append(leave);
    p.appendChild(row);
  }
}
