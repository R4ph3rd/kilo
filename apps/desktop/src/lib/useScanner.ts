import { useEffect, useLayoutEffect, useRef } from 'react';
import { isAppBusy } from '../app/busy';

/** Characters closer than this are one scanner burst. */
export const SCAN_GAP_MS = 50;
export const SCAN_MIN_LENGTH = 4;
const GS = '\x1d';

export interface FieldCapture {
  /**
   * A field that reads its own scans (it handles Enter itself): a burst typed wholly in it is left
   * to it.
   */
  self?: () => HTMLElement | null;
}

export interface ScannerOptions {
  /**
   * Recognise a burst even while a field has focus. The field gets back exactly its value and caret
   * from before the burst, Enter goes no further (no form submit), and `onScan` receives the field.
   * Only real key strokes count: a paste, a key held down, or a phone keyboard (predictive input,
   * composition) never make a burst.
   */
  fields?: FieldCapture;
}

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

interface Snapshot {
  value: string;
  start: number | null;
  end: number | null;
}

const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'CapsLock', 'NumLock']);

function isField(el: EventTarget | null): el is Field {
  if (el instanceof HTMLInputElement) return el.type !== 'checkbox' && el.type !== 'radio';
  return el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
}

function snapshotOf(el: Field): Snapshot {
  const select = el instanceof HTMLSelectElement;
  return {
    value: el.value,
    start: select ? null : el.selectionStart,
    end: select ? null : el.selectionEnd,
  };
}

/** Writes the old value back through the native setter, so that a controlled field hears of it. */
function restore(el: Field, snap: Snapshot): void {
  if (!el.isConnected) return;
  if (el.value !== snap.value) {
    const proto = Object.getPrototypeOf(el) as object;
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, snap.value);
    const type = el instanceof HTMLSelectElement ? 'change' : 'input';
    el.dispatchEvent(new Event(type, { bubbles: true }));
  }
  // Date and number inputs have no caret.
  if (!(el instanceof HTMLSelectElement) && snap.start !== null && snap.end !== null)
    el.setSelectionRange(snap.start, snap.end);
}

function listenWithFields(
  cb: { current: (code: string, field?: HTMLElement | null) => void },
  fields: { current: FieldCapture | undefined },
): () => void {
  let buf = '';
  let last = 0;
  /** State of each field before the first character of the burst reached it. */
  const before = new Map<Field, Snapshot>();
  /** True when the burst began outside the self-reading field. */
  let headElsewhere = false;
  const reset = () => {
    buf = '';
    headElsewhere = false;
    before.clear();
  };
  const onKey = (e: KeyboardEvent) => {
    if (isAppBusy() || e.isComposing) {
      reset();
      return;
    }
    const now = Date.now();
    if (now - last > SCAN_GAP_MS) reset();
    last = now;
    if (MODIFIERS.has(e.key)) return;
    const self = fields.current?.self?.() ?? null;
    if (e.key === 'Enter') {
      const own = self !== null && e.target === self && !headElsewhere;
      if (buf.length < SCAN_MIN_LENGTH || own) {
        reset();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const code = buf;
      const field = isField(e.target) ? e.target : null;
      for (const [el, snap] of before) restore(el, snap);
      reset();
      cb.current(code, field);
      return;
    }
    // AltGr (# or @ on a French layout) is reported as Control and Alt together.
    const altGr = e.getModifierState?.('AltGraph') === true;
    let ch: string | null = null;
    if (e.ctrlKey && !altGr && (e.key === ']' || e.code === 'BracketRight')) ch = GS;
    else if (e.key.length === 1 && (altGr || (!e.ctrlKey && !e.metaKey && !e.altKey))) ch = e.key;
    // A held key repeats faster than the gap; anything else (Tab, Backspace, a paste shortcut, an
    // unidentified key of a phone keyboard) is a person.
    if (ch === null || e.repeat) {
      reset();
      return;
    }
    const target = e.target;
    if (isField(target) && !before.has(target)) before.set(target, snapshotOf(target));
    if (buf === '' && target !== self) headElsewhere = true;
    buf += ch;
    // Inside a burst, keep a focused button from reacting to the keystrokes.
    if (buf.length > 1 && !isTextTarget(target)) e.preventDefault();
  };
  window.addEventListener('keydown', onKey, true);
  return () => window.removeEventListener('keydown', onKey, true);
}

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
 *
 * With `options.fields` (opt-in, receiving only) a burst is also recognised when a field has
 * focus, see `FieldCapture`.
 */
export function useScanner(
  onScan: (code: string, field?: HTMLElement | null) => void,
  enabled = true,
  options: ScannerOptions = {},
): void {
  const cb = useRef(onScan);
  // Layout effect, not a passive one: the latest callback must be in place as soon as the DOM
  // it was rendered with is committed. With a passive effect a scan landing between commit and
  // effect flush ran the previous closure (catalogue not loaded yet) and was dropped (K-PLT-071).
  const fields = useRef(options.fields);
  useLayoutEffect(() => {
    cb.current = onScan;
    fields.current = options.fields;
  });
  const capture = options.fields !== undefined;
  useEffect(() => {
    if (!enabled) return;
    if (capture) return listenWithFields(cb, fields);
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
  }, [enabled, capture]);
}
