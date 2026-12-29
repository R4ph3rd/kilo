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
