import { useEffect, useLayoutEffect, useRef } from 'react';
import { isAppBusy } from '../app/busy';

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
 *
 * A burst can start while nothing is focused and finish inside a text field when focus moves
 * mid-burst (the scan field taking focus after a render). The head typed outside is kept: if the
 * field then holds exactly the tail of the same burst, Enter delivers head + tail as one scan and
 * the field never sees a partial code.
 */
export function useScanner(onScan: (code: string) => void, enabled = true): void {
  const cb = useRef(onScan);
  // Layout effect, not a passive one: the latest callback must be in place as soon as the DOM
  // it was rendered with is committed. With a passive effect a scan landing between commit and
  // effect flush ran the previous closure (catalogue not loaded yet) and was dropped (K-PLT-071).
  useLayoutEffect(() => {
    cb.current = onScan;
  });
  useEffect(() => {
    if (!enabled) return;
    let buf = '';
    /** Characters of the current burst that landed in a text field, as typed and as inserted. */
    let tailCode = '';
    let tailInput = '';
    let last = 0;
    const reset = () => {
      buf = '';
      tailCode = '';
      tailInput = '';
    };
    const onKey = (e: KeyboardEvent) => {
      if (isAppBusy()) {
        reset();
        return;
      }
      const now = Date.now();
      if (now - last > SCAN_GAP_MS) reset();
      last = now;
      let ch: string | null = null;
      let inserts = false;
      if (e.ctrlKey && (e.key === ']' || e.code === 'BracketRight')) ch = GS;
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        ch = e.key;
        inserts = true;
      }
      if (isTextTarget(e.target)) {
        if (buf === '') return;
        if (e.key === 'Enter') {
          const el = e.target as HTMLInputElement;
          const code = buf + tailCode;
          if (code.length >= SCAN_MIN_LENGTH && 'value' in el && el.value === tailInput) {
            e.preventDefault();
            e.stopPropagation();
            el.value = '';
            reset();
            cb.current(code);
          } else reset();
          return;
        }
        if (ch !== null) {
          tailCode += ch;
          if (inserts) tailInput += ch;
        } else reset();
        return;
      }
      if (e.key === 'Enter') {
        if (buf.length >= SCAN_MIN_LENGTH) {
          e.preventDefault();
          const code = buf;
          reset();
          cb.current(code);
        } else reset();
        return;
      }
      if (ch === null) return;
      buf += ch;
      // Inside a burst, keep a focused button from reacting to the keystrokes.
      if (buf.length > 1) e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [enabled]);
}
