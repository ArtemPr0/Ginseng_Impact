/** Seconds after losing the lock in which a refused request keeps the pause screen (Chrome refuses for about one). */
const REFUSED_AFTER_UNLOCK = 2;

/** Keyboard + pointer-lock mouse input with per-step edge detection. Call `endStep()` after each fixed update. */
export class Input {
  private readonly down = new Set<string>();
  private readonly pressed = new Set<string>();
  private readonly mouseDownSet = new Set<number>();
  private readonly mousePressed = new Set<number>();
  private readonly mouseReleased = new Set<number>();
  /** When true, keys and mouse are swallowed by a UI panel. */
  uiOpen = false;
  /** When true, a click does not take the pointer (the title screen's first click only starts its music). */
  hold = false;
  mouseDX = 0;
  /** Wheel notches since the last takeWheel (down positive). */
  private wheel = 0;
  mouseDY = 0;
  locked = false;
  /** Playing without pointer lock, the browser having refused it. */
  private soft = false;
  /** When the pointer lock was last lost (performance.now), for a refusal that follows it. */
  private unlockedAt = -Infinity;

  /**
   * @param free Debug mode (`?at=` in the URL): behaves as if the pointer were locked so screenshots and
   * automated checks work without a user gesture; mouse look uses plain mouse movement.
   */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly free = false) {
    this.locked = free;
    window.addEventListener('keydown', (e) => {
      if (e.repeat || isTyping(e)) return;
      this.down.add(e.code);
      // Presses only count in play: a key pressed in a dialogue or the bag must not fire once the game resumes.
      if (this.locked && !this.uiOpen) this.pressed.add(e.code);
      if (['Space', 'Tab', 'F1', 'F2', 'F3', 'AltLeft', 'AltRight'].includes(e.code) || (e.altKey && e.code.startsWith('Digit'))) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.releaseAll());
    canvas.addEventListener('mousedown', (e) => {
      if (!this.locked && !this.free) {
        // (A refusal is the 'pointerlockerror' below; left uncaught, its promise put up the page's crash box.)
        if (!this.uiOpen && !this.hold) (canvas.requestPointerLock() as Promise<void> | undefined)?.catch?.(() => {});
        return;
      }
      this.mouseDownSet.add(e.button);
      this.mousePressed.add(e.button);
    });
    window.addEventListener('mouseup', (e) => { if (this.mouseDownSet.has(e.button)) this.mouseReleased.add(e.button); this.mouseDownSet.delete(e.button); });
    // The wheel: a held black hole's height (main.ts); the page must not scroll under it.
    canvas.addEventListener('wheel', (e) => { if (this.locked) { this.wheel += Math.sign(e.deltaY); e.preventDefault(); } }, { passive: false });
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
    document.addEventListener('pointerlockchange', () => {
      if (this.free) return;
      this.locked = document.pointerLockElement === this.canvas;
      this.pressed.clear();
      this.mousePressed.clear();
      if (!this.locked) { this.unlockedAt = performance.now(); this.releaseAll(); }
    });
    // A browser or embed that refuses the lock must not leave the player on the title: play on with the plain mouse
    // (movementX still turns the camera). Esc leaves, as the browser's own unlock would.
    // Not so just after the player left the lock: a browser refuses a click that follows Esc too soon, and the plain
    // mouse (a cursor over the game) is worse than the pause screen for one more click.
    document.addEventListener('pointerlockerror', () => {
      if (this.free || this.hold || this.uiOpen) return;
      if (performance.now() - this.unlockedAt < REFUSED_AFTER_UNLOCK * 1000) return;
      this.soft = true;
      this.locked = true;
      this.pressed.clear();
      this.mousePressed.clear();
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.soft && this.locked && !this.uiOpen) { this.locked = false; this.releaseAll(); }
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Lets go of every key and button (the window lost focus or the pointer): a held RMB must not stay charging. */
  private releaseAll(): void {
    this.down.clear();
    for (const b of this.mouseDownSet) this.mouseReleased.add(b);
    this.mouseDownSet.clear();
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }

  justPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  mouseDown(button: number): boolean {
    return this.mouseDownSet.has(button);
  }

  mouseJustPressed(button: number): boolean {
    return this.mousePressed.has(button);
  }

  mouseJustReleased(button: number): boolean {
    return this.mouseReleased.has(button);
  }

  /** Releases the pointer so a panel can be used. */
  unlock(): void {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    else if (this.soft) { this.locked = false; this.releaseAll(); }
  }

  /** Raw WASD axis in input space: x = right, z = forward (positive = forward). */
  moveAxis(): { x: number; z: number } {
    const x = (this.isDown('KeyD') ? 1 : 0) - (this.isDown('KeyA') ? 1 : 0);
    const z = (this.isDown('KeyW') ? 1 : 0) - (this.isDown('KeyS') ? 1 : 0);
    const len = Math.hypot(x, z);
    return len > 1 ? { x: x / len, z: z / len } : { x, z };
  }

  /** Returns and clears accumulated mouse motion. */
  /** Wheel notches since last asked (down positive). */
  takeWheel(): number { const w = this.wheel; this.wheel = 0; return w; }

  takeMouseDelta(): { dx: number; dy: number } {
    const d = { dx: this.mouseDX, dy: this.mouseDY };
    this.mouseDX = 0;
    this.mouseDY = 0;
    return d;
  }

  endStep(): void {
    this.pressed.clear();
    this.mousePressed.clear();
    this.mouseReleased.clear();
  }
}

/** A key pressed while typing into a text field (the lobby's room code, a name, chat): not a game key. */
export function isTyping(e: Event): boolean {
  const t = e.target as { tagName?: string; isContentEditable?: boolean } | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable === true);
}
