// FISCAL: canonical serialisation of the records that get signed. Changes need human review.
import { canonicalJson } from '../events/hash.js';
import type { Sale } from '../types/entities.js';

/** Fields that carry the signature itself; never part of the signed content. */
const SIGNATURE_FIELDS = ['signature', 'prevSignature'] as const;

export type FiscalRecordKind = 'ticket' | 'refund' | 'day' | 'month' | 'year';

function assertIntegersOnly(value: unknown, path: string): void {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new TypeError(`Non-integer number at ${path}`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => assertIntegersOnly(v, `${path}[${i}]`));
  } else if (typeof value === 'object' && value !== null) {
    for (const [k, v] of Object.entries(value)) assertIntegersOnly(v, `${path}.${k}`);
  }
}

/**
 * Canonical text of a fiscal record: `kind` prefix (no cross-type replay), sorted keys, no
 * whitespace, undefined omitted, signature fields stripped, integers only (throws otherwise).
 */
export function canonicalRecord(kind: FiscalRecordKind, record: object): string {
  const body: Record<string, unknown> = { ...(record as Record<string, unknown>) };
  for (const f of SIGNATURE_FIELDS) delete body[f];
  assertIntegersOnly(body, kind);
  return canonicalJson({ kind, record: body });
}

/** A ticket, including its perpetual grand total (`grandTotalMicros`) when set. */
export const canonicalTicket = (sale: Sale): string => canonicalRecord('ticket', sale);

/** A refund payload (the `sale.refunded` event payload). */
export const canonicalRefund = (refund: object): string => canonicalRecord('refund', refund);

/** A closure payload (`day.closed`, `month.closed`, `year.closed`). */
export const canonicalClosure = (kind: 'day' | 'month' | 'year', closure: object): string =>
  canonicalRecord(kind, closure);
