import { afterEach, describe, expect, it, vi } from 'vitest';
import { Input } from './Input';

type Handler = (e: Record<string, unknown>) => void;

/** The page as the Input sees it: a window, a document and a canvas that keep their listeners, so a test can fire them. */
function page(lock: () => unknown) {
  const handlers = new Map<string, Handler[]>();
  const on = (scope: string) => (type: string, fn: Handler) => {
    const key = `${scope}:${type}`;
    handlers.set(key, [...(handlers.get(key) ?? []), fn]);
  };
  const fire = (key: string, e: Record<string, unknown> = {}) => { for (const fn of handlers.get(key) ?? []) fn(e); };
  const canvas = { addEventListener: on('canvas'), requestPointerLock: lock };
  const doc = { addEventListener: on('document'), pointerLockElement: null as unknown, exitPointerLock() {} };
  vi.stubGlobal('window', { addEventListener: on('window') });
  vi.stubGlobal('document', doc);
  /** The browser grants or takes the lock. */
  const setLock = (held: boolean) => { doc.pointerLockElement = held ? canvas : null; fire('document:pointerlockchange'); };
  return { canvas: canvas as unknown as HTMLCanvasElement, fire, setLock };
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** Node's process, for its unhandled rejections (the suite runs in node; the project has no node types). */
type Listen = (event: 'unhandledRejection', fn: (reason: unknown) => void) => void;
const node = (globalThis as unknown as { process: { on: Listen; off: Listen } }).process;

describe('Input and a refused pointer lock (2026-12-29)', () => {
  it('a refused lock is not left as an unhandled rejection (it put up the "Something went wrong" box)', async () => {
    const seen: unknown[] = [];
    const note = (reason: unknown) => { seen.push(reason); };
    node.on('unhandledRejection', note);
    try {
      const p = page(() => Promise.reject(new Error('SecurityError: The user has exited the lock before this request was completed.')));
      new Input(p.canvas);
      p.fire('canvas:mousedown', { button: 0 });
      await new Promise((r) => setTimeout(r, 20));
      expect(seen).toEqual([]);
    } finally {
      node.off('unhandledRejection', note);
    }
  });

  it('a browser that returns nothing from the request (the old API) is fine too', () => {
    const p = page(() => undefined);
    const input = new Input(p.canvas);
    expect(() => p.fire('canvas:mousedown', { button: 0 })).not.toThrow();
    expect(input.locked).toBe(false);
  });

  it('a lock refused out of the blue plays on with the plain mouse (an embed that never grants it)', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(5000);
    const p = page(() => undefined);
    const input = new Input(p.canvas);
    p.fire('document:pointerlockerror');
    expect(input.locked).toBe(true);
    now.mockRestore();
  });

  it('a lock refused just after the player left it stays on the pause screen: the browser refuses for a moment after Esc, and the next click takes it', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const p = page(() => undefined);
    const input = new Input(p.canvas);
    p.setLock(true);
    expect(input.locked).toBe(true);
    now.mockReturnValue(10000);
    p.setLock(false); // (Esc)
    expect(input.locked).toBe(false);
    now.mockReturnValue(10600); // (a click 0.6 s later: refused)
    p.fire('document:pointerlockerror');
    expect(input.locked).toBe(false);
    now.mockReturnValue(11900);
    p.fire('document:pointerlockerror');
    expect(input.locked).toBe(false);
    // (Long after, a refusal is the embed's: play on with the plain mouse.)
    now.mockReturnValue(13000);
    p.fire('document:pointerlockerror');
    expect(input.locked).toBe(true);
  });
});
