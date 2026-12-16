// FISCAL: verification of signed tickets and refunds, and the receipt fingerprint.
import { sha256Hex } from '../events/hash.js';
import { verifyRecord, type Verifier } from '../devices/signer.js';
import type { Sale } from '../types/entities.js';
import { canonicalRefund, canonicalTicket } from './canonical.js';

/** Digits of the signature fingerprint printed on the receipt. */
export const SIGNATURE_FINGERPRINT_LENGTH = 8;

/**
 * Short fingerprint printed on the receipt: the first 8 hex characters (upper case) of the
 * SHA-256 of the signature text. It identifies the signature without disclosing all of it.
 */
export async function signatureFingerprint(signature: string): Promise<string> {
  return (await sha256Hex(signature)).slice(0, SIGNATURE_FINGERPRINT_LENGTH).toUpperCase();
}

/** True when the ticket carries a signature that verifies against its own content and `prevSignature`. */
export async function verifyTicketSignature(verifier: Verifier, sale: Sale): Promise<boolean> {
  if (!sale.signature) return false;
  try {
    return await verifyRecord(
      verifier,
      canonicalTicket(sale),
      sale.prevSignature ?? '',
      sale.signature,
    );
  } catch {
    return false;
  }
}

/** Same for a `sale.refunded` payload. */
export async function verifyRefundSignature(
  verifier: Verifier,
  refund: { signature?: string; prevSignature?: string },
): Promise<boolean> {
  if (!refund.signature) return false;
  try {
    return await verifyRecord(
      verifier,
      canonicalRefund(refund),
      refund.prevSignature ?? '',
      refund.signature,
    );
  } catch {
    return false;
  }
}
