/**
 * A code held in view counts once. It counts again only after it has left the view: missed by
 * several frames and for long enough, so that one blurred frame changes nothing.
 */
export function createScanGate({ misses = 3, ms = 1200 } = {}) {
  const held = new Map<string, { seen: number; missed: number }>();
  return {
    /** Feed every analysed frame (null when nothing is read). True when `code` is a new scan. */
    observe(code: string | null, now: number): boolean {
      for (const [other, h] of held) {
        if (other === code) continue;
        h.missed++;
        if (h.missed >= misses && now - h.seen >= ms) held.delete(other);
      }
      if (code === null) return false;
      const known = held.get(code);
      if (known) {
        known.seen = now;
        known.missed = 0;
        return false;
      }
      held.set(code, { seen: now, missed: 0 });
      return true;
    },
  };
}
