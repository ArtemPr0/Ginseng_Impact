/**
 * The multiplayer layer of the HUD: the lobby (host or join by room code, the four slots, heroes, mode and arena
 * votes, teams, ready, start), the session badge, name tags over friends, the kill feed, the match score and clock,
 * the 3-2-1, announcer callouts, the death screen, hit markers, the storm's edge, the Tab scoreboard, toasts, chat
 * and the podium. Plain DOM over the game. Anything another player typed (names, chat) goes in as text, never HTML.
 */
import './net.css';
import { Vector3, type PerspectiveCamera } from 'three';
import { ARENAS, ARENA_ORDER } from '../data/arenas';
import { edgeArrow } from './edgeArrow';
import { lobbyButtons } from './lobbyRows';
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
  /** The host's picks, shown to everyone. */
  arena: ArenaId;
  hostName: string;
  invite: string;
  /** The leaderboard (Board.top): you and everyone you have played with. */
  board: Array<{ name: string; rank: number; tier: string; wins: number; matches: number; me: boolean }>;
  boardSize: number;
  /** The game is on (the lobby opened from the pause screen): the way back to it, no START. */
  playing: boolean;
}

export interface TagView {
  x: number; y: number; z: number; name: string; color: number; hp: number; max: number; rank?: number; bounty?: boolean; down?: boolean; show: boolean;
  /** Co-op: held at the screen's edge with an arrow when they are off screen (never in PvP). */
  edge?: boolean;
  /** A line under the name (a downed friend: how to revive them). */
  prompt?: string;
}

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
  private lastBoard = '';
  private nameDraft = '';
  private codeDraft = '';
  private boardOpen = false;
  private readonly leaveBtn = el('button', 'hud-new-game hud-friends', 'LEAVE SESSION');
  private friendsBtn: HTMLButtonElement | null = null;
  private copied: 'link' | 'code' | 'failed' | null = null;

  onHost?: (name: string) => void;
  onJoin?: (code: string, name: string) => void;
  onLeave?: () => void;
  onStart?: () => void;
  onMode?: (m: GameMode) => void;
  onArena?: (a: ArenaId) => void;
  onHero?: (h: number) => void;
  onTeam?: (slot: number, team: 0 | 1) => void;
  onKick?: (slot: number) => void;
  /** Copies the invite link (or the code): whether it reached the clipboard. */
  onCopy?: (what: 'link' | 'code') => boolean;
  onClose?: () => void;
  /** The lobby opened mid-game was left with BACK TO GAME or Esc: the game resumes. */
  onBack?: () => void;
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
    // Esc leaves the lobby (opened mid-game: back to the game), unless someone is typing in chat.
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.lobbyOpen && !this.chatOpen) { e.stopPropagation(); this.backToGame(); } });
    // The way in, on the title screen beside NEW GAME and QUALITY.
    const prompt = document.getElementById('hud-prompt');
    const quality = document.getElementById('hud-quality');
    if (prompt) {
      const b = el('button', 'hud-new-game hud-friends', 'PLAY WITH FRIENDS');
      b.type = 'button';
      b.addEventListener('click', (e) => { e.stopPropagation(); this.openLobby(); });
      if (quality?.nextSibling) prompt.insertBefore(b, quality.nextSibling); else prompt.appendChild(b);
      // (On the pause screen while together: the way out of the session.)
      this.leaveBtn.type = 'button';
      this.leaveBtn.style.display = 'none';
      this.leaveBtn.addEventListener('click', (e) => { e.stopPropagation(); this.onLeave?.(); });
      b.after(this.leaveBtn);
      this.friendsBtn = b;
    }
  }

  /** In a session or not: the pause screen's buttons follow. */
  setOnline(on: boolean): void {
    const v = on ? '' : 'none';
    if (this.leaveBtn.style.display !== v) this.leaveBtn.style.display = v;
    if (this.friendsBtn) { const t = on ? 'SESSION' : 'PLAY WITH FRIENDS'; if (this.friendsBtn.textContent !== t) this.friendsBtn.textContent = t; }
  }

  get lobbyOpen(): boolean { return this.lobby.classList.contains('open'); }
  get chatOpen(): boolean { return this.chatEl.classList.contains('on'); }

  openLobby(): void {
    this.lobby.classList.add('open');
    this.lastLobby = '';
    this.copied = null;
    if (document.pointerLockElement) document.exitPointerLock();
  }

  closeLobby(): void {
    this.lobby.classList.remove('open');
    this.onClose?.();
  }

  /** BACK TO GAME (or Esc) from the lobby opened mid-game: closed, and the game picks up again. */
  private backToGame(): void {
    this.closeLobby();
    this.onBack?.();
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
    const rankRow = el('div', 'nh-row nh-rankrow');
    rankRow.append(el('div', 'nh-rankline', `Arena rank ${v.rank.rank} · ${v.rank.tier} · ${Math.round(v.rank.toNext * 100)}% to next`));
    const boardBtn = el('button', `nh-btn small${this.boardOpen ? ' on' : ''}`, this.boardOpen ? 'HIDE LEADERBOARD' : `LEADERBOARD (${v.boardSize})`);
    boardBtn.addEventListener('click', () => { this.boardOpen = !this.boardOpen; this.lastLobby = ''; this.renderLobby(v); });
    rankRow.append(boardBtn);
    c.append(rankRow);
    if (this.boardOpen) c.append(this.leaderboard(v));
    if (v.stage === 'home') {
      c.append(el('div', 'nh-steps', '1 · Host a room    2 · Send your friends the code or the link    3 · Everyone picks a hero    4 · The host starts'));
      const name = el('input', 'nh-input name');
      name.value = this.nameDraft || v.name;
      name.maxLength = 16;
      name.placeholder = 'Your name';
      const rowN = el('div', 'nh-row');
      rowN.append(el('span', 'nh-label', 'NAME'), name);
      const host = el('button', 'nh-btn hot', 'HOST A ROOM');
      host.addEventListener('click', () => this.onHost?.(name.value.trim() || v.name));
      const code = el('input', 'nh-input code');
      // (A whole invite link can be pasted here too.)
      code.maxLength = 300;
      code.placeholder = 'CODE OR LINK';
      code.value = this.codeDraft || v.code;
      code.addEventListener('input', () => { if (!code.value.includes('/')) code.value = code.value.toUpperCase(); });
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
    // In the lobby: the code, and ways to send it.
    const codeBox = el('div', 'nh-codebox');
    codeBox.append(el('div', 'nh-label', 'ROOM CODE'), el('div', 'nh-code', v.code));
    const rowC = el('div', 'nh-row');
    const copyLink = el('button', 'nh-btn', this.copied === 'link' ? 'LINK COPIED ✓' : 'COPY INVITE LINK');
    const copyCode = el('button', 'nh-btn', this.copied === 'code' ? 'CODE COPIED ✓' : 'COPY CODE');
    const copy = (what: 'link' | 'code') => {
      this.copied = this.onCopy?.(what) ? what : 'failed';
      this.lastLobby = '';
      this.renderLobby(v);
      if (this.copied === 'failed') (this.card.querySelector('input.nh-link') as HTMLInputElement | null)?.select();
    };
    copyLink.addEventListener('click', () => copy('link'));
    copyCode.addEventListener('click', () => copy('code'));
    rowC.append(copyLink, copyCode);
    codeBox.append(rowC);
    if (this.copied === 'failed' && v.invite) {
      // (Nothing could copy: the link, selected, for Ctrl/Cmd+C.)
      const link = el('input', 'nh-input nh-link');
      link.readOnly = true;
      link.value = v.invite;
      link.addEventListener('focus', () => link.select());
      codeBox.append(el('div', 'nh-err', 'Your browser blocked copying: press Ctrl+C (Cmd+C on a Mac) to copy the link'), link);
    }
    c.append(codeBox);
    // Mode: the host picks.
    c.append(el('div', 'nh-label', v.playing ? 'MODE · PLAYING NOW' : v.isHost ? 'MODE' : `MODE · ${v.hostName.toUpperCase()} PICKS`));
    const modes = el('div', 'nh-modes');
    const blurbs: Record<GameMode, string> = {
      coop: 'Explore the kingdom together. Tougher mobs, loot is shared: first to grab it keeps it, revive fallen friends.',
      ffa: 'Everyone for themselves. One life a round: last one standing takes it. First to 3 rounds.',
      duo: 'Two teams of two. Revive your teammate; last team standing takes the round. First to 3 rounds.',
    };
    const row = lobbyButtons(v);
    for (const m of ['coop', 'ffa', 'duo'] as GameMode[]) {
      if (row.modesLocked && v.mode !== m) continue;
      const card = el('div', `nh-card${v.mode === m ? ' on' : ''}${row.modesLocked ? ' locked' : ''}`);
      card.append(el('div', 'nh-card-t', MODE_NAMES[m].toUpperCase()), el('div', 'nh-card-b', blurbs[m]));
      if (!row.modesLocked) card.addEventListener('click', () => this.onMode?.(m));
      modes.appendChild(card);
    }
    c.append(modes);
    if (v.mode !== 'coop') {
      c.append(el('div', 'nh-label', v.isHost ? 'ARENA' : `ARENA · ${v.hostName.toUpperCase()} PICKS`));
      const arenas = el('div', 'nh-arenas');
      for (const id of ARENA_ORDER) {
        if (row.modesLocked && v.arena !== id) continue;
        const a = ARENAS[id];
        const card = el('div', `nh-card${v.arena === id ? ' on' : ''}${row.modesLocked ? ' locked' : ''}`);
        card.append(el('div', 'nh-card-t', a.name.toUpperCase()), el('div', 'nh-card-b', a.blurb));
        if (!row.modesLocked) card.addEventListener('click', () => this.onArena?.(id));
        arenas.appendChild(card);
      }
      c.append(arenas);
    }
    // Players: everyone picks their own hero (kept all game: no swapping while playing together).
    c.append(el('div', 'nh-label', `PLAYERS · ${v.members.length}/4 · PICK YOUR HERO`));
    const slots = el('div', 'nh-slots');
    for (let s = 0; s < 4; s++) {
      const m = v.members.find((x) => x.slot === s);
      if (!m) { slots.appendChild(el('div', 'nh-slot empty', 'WAITING FOR A FRIEND')); continue; }
      const box = el('div', `nh-slot${m.slot === v.mySlot ? ' me' : ''}`);
      const nm = el('div', 'nh-slot-name');
      const dot = el('span', 'nh-dot');
      const color = v.mode === 'duo' ? TEAM_COLORS[m.team] : m.color;
      dot.style.color = hex(color);
      nm.append(dot, el('span', 'nh-slot-who', m.name + (m.slot === v.mySlot ? ' (you)' : '')));
      box.append(nm, el('div', 'nh-slot-hero', ROSTER[m.hero]?.name ?? ''),
        el('div', 'nh-slot-meta', `Rank ${m.rank}${m.slot === 0 ? ' · host' : ` · ${m.ping} ms`}`));
      if (m.slot === v.mySlot) {
        const heroes = el('div', 'nh-heroes');
        ROSTER.forEach((h, i) => {
          const b = el('button', `nh-btn nh-hero${m.hero === i ? ' on' : ''}`, h.name.replace('Sir ', ''));
          b.addEventListener('click', () => this.onHero?.(i));
          heroes.appendChild(b);
        });
        box.append(heroes);
      }
      const tools = el('div', 'nh-heroes');
      if (v.mode === 'duo') {
        const t = el('button', 'nh-btn nh-hero', `TEAM ${TEAM_NAMES[m.team].toUpperCase()}`);
        t.style.color = hex(TEAM_COLORS[m.team]);
        if (v.isHost) t.addEventListener('click', () => this.onTeam?.(m.slot, m.team === 0 ? 1 : 0)); else t.disabled = true;
        tools.append(t);
      }
      if (v.isHost && m.slot !== 0) {
        const k = el('button', 'nh-btn nh-hero', 'KICK');
        k.addEventListener('click', () => this.onKick?.(m.slot));
        tools.append(k);
      }
      if (tools.childElementCount) box.append(tools);
      slots.appendChild(box);
    }
    c.append(slots);
    const rowA = el('div', 'nh-row');
    for (const b of row.buttons) {
      if (b === 'start') {
        const need = v.mode !== 'coop' && v.members.length < 2;
        const start = el('button', 'nh-btn hot', need ? 'NEED 2 PLAYERS' : 'START');
        start.disabled = !v.canStart || need;
        start.addEventListener('click', () => this.onStart?.());
        rowA.append(start);
      } else if (b === 'wait') rowA.append(el('div', 'nh-wait', `Waiting for ${v.hostName} to start…`));
      else if (b === 'back') {
        const back = el('button', 'nh-btn hot', 'BACK TO GAME');
        back.addEventListener('click', () => this.backToGame());
        rowA.append(back);
      } else {
        const leave = el('button', 'nh-btn', 'LEAVE');
        leave.addEventListener('click', () => this.onLeave?.());
        rowA.append(leave);
      }
    }
    c.append(rowA, el('div', 'nh-err', v.error));
  }

  /** The leaderboard: you and everyone you have played with (and everyone they had met). */
  private leaderboard(v: LobbyView): HTMLElement {
    const box = el('div', 'nh-ladder');
    box.append(el('div', 'nh-card-b', 'You and everyone you have played with (and everyone they had met), swapped whenever you play together.'));
    const t = el('div', 'nh-ladder-rows');
    v.board.forEach((e, i) => {
      const r = el('div', `nh-ladder-row${e.me ? ' me' : ''}`);
      r.append(el('span', 'nh-ladder-n', `${i + 1}`), el('span', 'nh-ladder-name', e.name + (e.me ? ' (you)' : '')),
        el('span', '', `Rank ${e.rank}${e.tier ? ` ${e.tier}` : ''}`), el('span', '', `${e.wins} wins`), el('span', '', `${e.matches} played`));
      t.append(r);
    });
    box.append(t);
    return box;
  }

  // ---- in game ----
  badge(text: string | null): void {
    this.badgeEl.classList.toggle('on', !!text);
    if (text && this.badgeEl.textContent !== text) this.badgeEl.textContent = text;
  }

  tags(list: TagView[]): void {
    while (this.tagEls.length < list.length) {
      const d = el('div', 'nh-tag');
      d.append(el('div', 'nh-tag-rank'), el('div', 'nh-tag-name'), el('div', 'nh-tag-bar'), el('div', 'nh-tag-prompt'), el('div', 'nh-tag-arrow', '➤'));
      (d.children[2] as HTMLElement).appendChild(el('div', 'nh-tag-fill'));
      this.tagLayer.appendChild(d);
      this.tagEls.push(d);
    }
    const w = window.innerWidth, h = window.innerHeight;
    this.tagEls.forEach((d, i) => {
      const t = list[i];
      if (!t || !t.show) { d.style.display = 'none'; return; }
      const dist = this.camera.position.distanceTo(this.v.set(t.x, t.y, t.z));
      this.v.set(t.x, t.y + 2.35, t.z).project(this.camera);
      const at = edgeArrow(this.v.x, this.v.y, this.v.z > 1, w, h, 48);
      // (PvP tags only near and on screen; a co-op friend is always findable, near or far, ahead or behind.)
      if (!t.edge && (at.edge || dist > 140)) { d.style.display = 'none'; return; }
      d.style.display = 'block';
      // (Held at the edge: the whole tag stays on screen, not half of it past the border; its text sets its width.)
      const half = at.edge ? Math.min(w / 2, d.offsetWidth / 2 + 8) : 0;
      d.style.left = `${at.edge ? Math.max(half, Math.min(w - half, at.x)) : at.x}px`;
      d.style.top = `${at.y}px`;
      d.style.color = hex(t.color);
      d.style.opacity = at.edge ? '0.9' : String(Math.max(0.45, 1 - dist / 160));
      d.classList.toggle('edge', at.edge);
      const arrow = d.children[4] as HTMLElement;
      if (at.edge) arrow.style.transform = `rotate(${at.angle}rad)`;
      const pr = d.children[3] as HTMLElement;
      const pt = t.prompt ?? (at.edge || dist > 60 ? `${Math.round(dist)} m` : '');
      if (pr.textContent !== pt) pr.textContent = pt;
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
    // (A banner, not a digit: one line, smaller, not pulsing.)
    this.countEl.classList.toggle('long', !!n && n.length > 3);
    if (n && this.countEl.textContent !== n) this.countEl.textContent = n;
  }

  /** The winner's moment: nothing else on screen (no streak calls over VICTORY). */
  cinematic(on: boolean): void { this.root.classList.toggle('cinematic', on); }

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
    // (Called every frame while Tab is held: the table is built again only when what it shows changed; review N6.)
    const key = head ? JSON.stringify([head, rows]) : '';
    if (key === this.lastBoard) return;
    this.lastBoard = key;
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
