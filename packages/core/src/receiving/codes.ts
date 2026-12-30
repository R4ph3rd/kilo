// Identity of a stored code, and who owns it when two offline devices claimed it. Pure.
import { aliasKey, decodeScan } from './decode.js';

/** The event that claimed a code: data carried by the log, never the local arrival order. */
export interface Claim {
  /** Event time, UTC ISO 8601. */
  at: string;
  eventId: string;
}

/** Total order of claims: earliest event time, then smallest event id. */
export function claimBefore(a: Claim, b: Claim): boolean {
  const ta = Date.parse(a.at) || 0;
  const tb = Date.parse(b.at) || 0;
  return ta !== tb ? ta < tb : a.eventId < b.eventId;
}

/** A GTIN-14 of an in-store EAN-13 is written back as its 13 digits. */
const unpad = (code: string): string => (/^02\d{12}$/.test(code) ? code.slice(1) : code);

/**
 * The identity of a stored code (alias or reference GTIN): the alias key of a scan of it, or the
 * text itself when it has none. Codes stored raw by older versions get the same identity.
 */
export function codeIdentity(code: string): string {
  return aliasKey(decodeScan(unpad(code)))?.key ?? code;
}

/** Item part of a stored in-store weighed code, when it has one. */
export function weighedKeyOf(code: string): string | undefined {
  return aliasKey(decodeScan(unpad(code)))?.weighedKey;
}

/** One product holding one code at one supplier, by an alias, a reference GTIN or a correction. */
export interface CodeHold {
  supplierId: string;
  identity: string;
  productId: string;
  claim: Claim;
  /** True for a `code_alias.reassigned` event. */
  reassignment: boolean;
  /** Reassignment only: event ids of the claims its author saw and corrected. */
  supersedes?: readonly string[];
}

/**
 * The holds that count. A reassignment beats every claim of another product on its code at its
 * supplier, whatever their times. Between reassignments, one that another was made after seeing
 * (`supersedes`) is out, whatever the clocks say; of the rest only the latest (time, then id)
 * counts.
 */
export function effectiveHolds<T extends CodeHold>(holds: readonly T[]): T[] {
  const key = (h: CodeHold) => `${h.supplierId}\u0000${h.identity}`;
  const replaced = new Set<string>();
  for (const h of holds) for (const id of h.supersedes ?? []) replaced.add(`${key(h)}\u0000${id}`);
  const latest = new Map<string, T>();
  for (const h of holds) {
    if (!h.reassignment || replaced.has(`${key(h)}\u0000${h.claim.eventId}`)) continue;
    const best = latest.get(key(h));
    if (!best || claimBefore(best.claim, h.claim)) latest.set(key(h), h);
  }
  return holds.filter((h) => {
    const win = latest.get(key(h));
    if (!win) return true;
    return h === win || (!h.reassignment && h.productId === win.productId);
  });
}
