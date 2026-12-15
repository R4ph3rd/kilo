import { useEffect, useRef } from 'react';

/** Characters closer than this are one scanner burst. */
export const SCAN_GAP_MS = 50;
export const SCAN_MIN_LENGTH = 4;
const GS = '\x1d';

function isTextTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable
  );
}

/**
 * Captures HID keyboard-mode scanner bursts anywhere on the screen: characters less than 50 ms
 * apart, ended by Enter, at least 4 long. Ignored while a text field has focus, except the
 * ScanField which handles Enter itself. GS arrives as Ctrl+] or a literal `<GS>`: passed raw,
 * core decodes it.
 */
export function useScanner(onScan: (code: string) => void, enabled = true): void {
  const cb = useRef(onScan);
  useEffect(() => {
    cb.current = onScan;
  });
  useEffect(() => {
    if (!enabled) return;
    let buf = '';
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      if (isTextTarget(e.target)) {
        buf = '';
        return;
      }
      const now = Date.now();
      if (now - last > SCAN_GAP_MS) buf = '';
      last = now;
      if (e.key === 'Enter') {
        if (buf.length >= SCAN_MIN_LENGTH) {
          e.preventDefault();
          const code = buf;
          buf = '';
          cb.current(code);
        } else {
          buf = '';
        }
        return;
      }
      let ch: string | null = null;
      if (e.ctrlKey && (e.key === ']' || e.code === 'BracketRight')) ch = GS;
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) ch = e.key;
      if (ch === null) return;
      buf += ch;
      // Inside a burst, keep a focused button from reacting to the keystrokes.
      if (buf.length > 1) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
