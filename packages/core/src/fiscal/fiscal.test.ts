import { describe, expect, it } from 'vitest';
import {
  EMPTY_GRAND_TOTALS,
  SimulatedSigner,
  WebCryptoSigner,
  WebCryptoVerifier,
  addToGrandTotals,
  canonicalClosure,
  canonicalRefund,
  canonicalTicket,
  computeClosureTotals,
  monthsMissing,
  signRecord,
  sumClosureTotals,
  validateEventPayload,
  verifyRecord,
  type Sale,
  type Signer,
  type Verifier,
} from '../index.js';

const vat = (vatBps: number, ttc: number) => {
  const ht = Math.round(ttc / (1 + vatBps / 10000));
  return { vatBps, baseHtMicros: ht, vatMicros: ttc - ht, ttcMicros: ttc };
};
const sale = (total: number, method: 'cash' | 'card', bps = 550, change = 0) => ({
  totalMicros: total,
  payments: [{ method, amountMicros: total + change }],
  changeMicros: change,
  vat: [vat(bps, total)],
});

describe('closure totals', () => {
  const s1 = sale(10_500_000, 'cash', 550, 500_000);
  const s2 = sale(4_000_000, 'card', 2000);
  const refund = { totalMicros: 1_000_000, method: 'card' as const, vat: [vat(2000, 1_000_000)] };

  it('computes totals from tickets and refunds', () => {
    const t = computeClosureTotals([s1, s2], [refund], 2);
    expect(t.salesCount).toBe(2);
    expect(t.refundsCount).toBe(1);
    expect(t.abandonedCount).toBe(2);
    expect(t.salesTotalMicros).toBe(14_500_000);
    expect(t.netTotalMicros).toBe(13_500_000);
    expect(t.byMethod).toEqual([
      { method: 'cash', salesMicros: 10_500_000, refundsMicros: 0, netMicros: 10_500_000 },
      { method: 'card', salesMicros: 4_000_000, refundsMicros: 1_000_000, netMicros: 3_000_000 },
    ]);
    expect(t.byVat.map((v) => v.vatBps)).toEqual([550, 2000]);
    expect(t.byVat[1]?.ttcMicros).toBe(3_000_000);
  });

  it('month totals from Z totals equal totals from the tickets', () => {
    const day1 = computeClosureTotals([s1], [], 0);
    const day2 = computeClosureTotals([s2], [refund], 1);
    expect(sumClosureTotals([day1, day2])).toEqual(computeClosureTotals([s1, s2], [refund], 1));
  });
});

describe('grand totals', () => {
  it('run forever, refunds reduce net and accumulate apart', () => {
    let g = addToGrandTotals(null, {
      salesCount: 3,
      refundsCount: 0,
      salesTotalMicros: 30_000_000,
      refundsTotalMicros: 0,
    });
    g = addToGrandTotals(g, {
      salesCount: 1,
      refundsCount: 1,
      salesTotalMicros: 5_000_000,
      refundsTotalMicros: 2_000_000,
    });
    expect(g).toEqual({
      salesCount: 4,
      refundsCount: 1,
      salesTotalMicros: 35_000_000,
      refundsTotalMicros: 2_000_000,
      netTotalMicros: 33_000_000,
    });
    const same = addToGrandTotals(g, {
      salesCount: 0,
      refundsCount: 0,
      salesTotalMicros: 0,
      refundsTotalMicros: 0,
    });
    expect(same).toEqual(g);
    expect(EMPTY_GRAND_TOTALS.netTotalMicros).toBe(0);
  });
  it('refuses a negative delta (no reset)', () => {
    expect(() =>
      addToGrandTotals(null, {
        salesCount: -1,
        refundsCount: 0,
        salesTotalMicros: 0,
        refundsTotalMicros: 0,
      } as never),
    ).toThrow();
  });
  it('lists the months still open in a year', () => {
    expect(monthsMissing('2026', ['2026-01', '2026-03'])).toHaveLength(10);
    expect(monthsMissing('2026', [])[0]).toBe('2026-01');
  });
});

describe('canonical records', () => {
  const ticket: Sale = {
    id: 's1',
    at: '2026-01-01T10:00:00.000Z',
    lines: [],
    totalMicros: 1_000_000 as Sale['totalMicros'],
    payments: [],
    grandTotalMicros: 1_000_000 as Sale['totalMicros'],
  };
  it('is stable to key order and ignores signature fields', () => {
    const shuffled = Object.fromEntries(Object.entries(ticket).reverse()) as Sale;
    expect(canonicalTicket(shuffled)).toBe(canonicalTicket(ticket));
    expect(canonicalTicket({ ...ticket, signature: 'x', prevSignature: 'y' })).toBe(
      canonicalTicket(ticket),
    );
  });
  it('rejects floats and separates record kinds', () => {
    expect(() => canonicalTicket({ ...ticket, totalMicros: 1.5 as never })).toThrow();
    expect(canonicalRefund(ticket)).not.toBe(canonicalTicket(ticket));
    expect(canonicalClosure('day', { day: 'd' })).not.toBe(canonicalClosure('month', { day: 'd' }));
  });
});

describe.each([
  ['WebCrypto ECDSA P-256', async () => WebCryptoSigner.generate()],
  ['simulator', async () => new SimulatedSigner('k1')],
] as const)('sign and verify (%s)', (_name, make) => {
  const verifierOf = async (s: Signer): Promise<Verifier> =>
    s instanceof SimulatedSigner ? s : WebCryptoVerifier.fromJwk(s.publicKeyJwk);

  it('verifies, then fails on a changed byte, previous signature or another key', async () => {
    const signer = await make();
    const verifier = await verifierOf(signer);
    const sig = await signRecord(signer, 'canon', 'prev');
    expect(await verifyRecord(verifier, 'canon', 'prev', sig)).toBe(true);
    expect(await verifyRecord(verifier, 'canoN', 'prev', sig)).toBe(false);
    expect(await verifyRecord(verifier, 'canon', 'pre', sig)).toBe(false);
    expect(await verifyRecord(verifier, 'canon', null, sig)).toBe(false);
    expect(await verifyRecord(verifier, 'canon', 'prev', 'garbage!')).toBe(false);
    const other = await (name_is_sim(signer)
      ? new SimulatedSigner('k2')
      : WebCryptoSigner.generate());
    expect(await verifyRecord(await verifierOf(other), 'canon', 'prev', sig)).toBe(false);
  });

  it('chains signatures', async () => {
    const signer = await make();
    const a = await signRecord(signer, 'a', null);
    const b = await signRecord(signer, 'b', a);
    expect(await verifyRecord(await verifierOf(signer), 'b', a, b)).toBe(true);
  });
});
function name_is_sim(s: Signer): boolean {
  return s instanceof SimulatedSigner;
}

describe('WebCrypto signer', () => {
  it('exposes a P-256 public JWK only, and the simulator is deterministic', async () => {
    const s = await WebCryptoSigner.generate();
    expect(s.publicKeyJwk.kty).toBe('EC');
    expect(s.publicKeyJwk.crv).toBe('P-256');
    expect(s.publicKeyJwk.d).toBeUndefined();
    const sim = new SimulatedSigner('x');
    const bytes = new Uint8Array([1, 2, 3]);
    expect(await sim.sign(bytes)).toBe(await new SimulatedSigner('x').sign(bytes));
  });
});

describe('payload guards for the fiscal events', () => {
  const totals = computeClosureTotals([sale(1_000_000, 'cash')], []);
  const grand = addToGrandTotals(null, totals);
  const month = { month: '2026-01', salesCount: 1, totalMicros: 1_000_000, headHash: 'h' };

  it('accepts old and new closure shapes', () => {
    expect(validateEventPayload('month.closed', month)).toBeUndefined();
    expect(
      validateEventPayload('month.closed', {
        ...month,
        totals,
        grand,
        signature: 's',
        prevSignature: '',
      }),
    ).toBeUndefined();
    expect(
      validateEventPayload('year.closed', {
        ...month,
        month: undefined,
        year: '2026',
        totals,
        grand,
      }),
    ).toBeUndefined();
    const day = { day: '2026-01-01', salesCount: 0, totalMicros: 0, headHash: 'h' };
    expect(validateEventPayload('day.closed', day)).toBeUndefined();
    expect(validateEventPayload('day.closed', { ...day, grand, signature: 's' })).toBeUndefined();
  });
  it('rejects malformed closures', () => {
    expect(validateEventPayload('month.closed', { ...month, month: '2026-13' })).toBeTruthy();
    expect(validateEventPayload('year.closed', { ...month, year: '26' })).toBeTruthy();
    expect(
      validateEventPayload('month.closed', { ...month, grand: { ...grand, netTotalMicros: 1.5 } }),
    ).toBeTruthy();
    expect(
      validateEventPayload('month.closed', { ...month, totals: { ...totals, byVat: 1 } }),
    ).toBeTruthy();
    expect(
      validateEventPayload('day.closed', {
        day: 'd',
        salesCount: 0,
        totalMicros: 0,
        headHash: 'h',
        signature: '',
      }),
    ).toBeTruthy();
  });
  it('guards the new event types', () => {
    const jwk = { kty: 'EC', crv: 'P-256', x: 'a', y: 'b' };
    expect(
      validateEventPayload('device.key_registered', {
        deviceId: 'D',
        publicKeyJwk: jwk,
        algorithm: 'ECDSA-P256-SHA256',
      }),
    ).toBeUndefined();
    expect(
      validateEventPayload('device.key_registered', {
        deviceId: 'D',
        publicKeyJwk: { ...jwk, kty: 'RSA' },
        algorithm: 'ECDSA-P256-SHA256',
      }),
    ).toBeTruthy();
    expect(
      validateEventPayload('ticket.duplicated', { saleId: 's', copyNumber: 1 }),
    ).toBeUndefined();
    expect(validateEventPayload('ticket.duplicated', { saleId: 's', copyNumber: 0 })).toBeTruthy();
    const arch = {
      period: '2026-01',
      eventCount: 3,
      firstHash: 'a',
      lastHash: 'b',
      manifestHash: 'c',
      signature: 's',
    };
    expect(validateEventPayload('archive.created', arch)).toBeUndefined();
    expect(validateEventPayload('archive.created', { ...arch, eventCount: -1 })).toBeTruthy();
    expect(validateEventPayload('tech.event', { kind: 'pin_failed' })).toBeUndefined();
    expect(validateEventPayload('tech.event', { kind: 'error', detail: 'x' })).toBeUndefined();
    expect(validateEventPayload('tech.event', { kind: 'nope' })).toBeTruthy();
  });
  it('accepts optional signature fields on sales and refunds', () => {
    const refund = { refundId: 'r', saleId: 's', lines: [], totalMicros: 1 };
    expect(validateEventPayload('sale.refunded', refund)).toBeUndefined();
    expect(
      validateEventPayload('sale.refunded', {
        ...refund,
        signature: 'x',
        prevSignature: 'y',
        grandTotalMicros: 5,
      }),
    ).toBeUndefined();
    expect(
      validateEventPayload('sale.refunded', { ...refund, grandTotalMicros: 1.5 }),
    ).toBeTruthy();
  });
});
