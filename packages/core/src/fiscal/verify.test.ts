import { describe, expect, it } from 'vitest';
import { SimulatedSigner, signRecord } from '../devices/signer.js';
import type { Sale } from '../types/entities.js';
import { canonicalTicket } from './canonical.js';
import { signatureFingerprint, verifyTicketSignature } from './verify.js';

const signer = new SimulatedSigner('k');
const base = { id: 's1', at: '2026-01-01T00:00:00Z', lines: [], totalMicros: 5, payments: [] };

describe('ticket verification', () => {
  it('verifies a signed ticket and rejects a changed one or a missing signature', async () => {
    const body = { ...base, grandTotalMicros: 5 } as unknown as Sale;
    const signature = await signRecord(signer, canonicalTicket(body), 'p');
    const sale = { ...body, signature, prevSignature: 'p' };
    expect(await verifyTicketSignature(signer, sale)).toBe(true);
    expect(await verifyTicketSignature(signer, { ...sale, totalMicros: 6 as never })).toBe(false);
    expect(await verifyTicketSignature(signer, body)).toBe(false);
  });

  it('fingerprints a signature on 8 upper-case hex characters, deterministically', async () => {
    const a = await signatureFingerprint('abc');
    expect(a).toMatch(/^[0-9A-F]{8}$/);
    expect(a).toBe('BA7816BF'); // SHA-256("abc") starts with ba7816bf
    expect(await signatureFingerprint('abd')).not.toBe(a);
  });
});
