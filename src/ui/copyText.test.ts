import { describe, expect, it, vi } from 'vitest';
import { copyText } from './copyText';

/** A stand-in document: a textarea and execCommand('copy'), as a browser has them. */
function fakeDoc(copies: boolean) {
  const made: Array<{ value: string; removed: boolean }> = [];
  return {
    made,
    doc: {
      createElement: () => {
        const t = { value: '', style: {} as Record<string, string>, removed: false, setAttribute() {}, select() {}, focus() {}, remove() { t.removed = true; } };
        made.push(t);
        return t;
      },
      body: { appendChild: () => {} },
      execCommand: vi.fn(() => copies),
    },
  };
}

describe('copyText (playtest 2026-11-20: the invite link never reached the clipboard)', () => {
  it('copies with the old copy command inside the click, where the itch frame blocks the clipboard API', () => {
    const { doc, made } = fakeDoc(true);
    const nav = { clipboard: { writeText: vi.fn(() => Promise.reject(new Error('blocked'))) } };
    expect(copyText('https://x/?room=ABCDE', doc as never, nav as never)).toBe(true);
    expect(doc.execCommand).toHaveBeenCalledWith('copy');
    expect(made[0].value).toBe('https://x/?room=ABCDE');
    expect(made[0].removed).toBe(true);
  });

  it('says so when nothing could copy (the page then shows the link to copy by hand)', () => {
    const { doc } = fakeDoc(false);
    expect(copyText('abc', doc as never, {} as never)).toBe(false);
  });

  it('also hands the text to the clipboard API where there is one', () => {
    const { doc } = fakeDoc(true);
    const writeText = vi.fn(() => Promise.resolve());
    copyText('abc', doc as never, { clipboard: { writeText } } as never);
    expect(writeText).toHaveBeenCalledWith('abc');
  });
});
