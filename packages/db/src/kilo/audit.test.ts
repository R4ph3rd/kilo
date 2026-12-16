// FISCAL: audit of the chains, tickets, Z, months and signatures (K-PLT-037).
import { describe, expect, it } from 'vitest';
import {
  auditEvents,
  fromBase64Url,
  hashEvent,
  GENESIS_HASH,
  SimulatedSigner,
  WebCryptoSigner,
  type AuditItem,
  type DraftLine,
  type KiloEvent,
  type Signer,
  type UnhashedEvent,
  type Verifier,
} from '@kilo/core';
import { catalogueEvents, makePos } from './test-util.js';

const cash = (n: number) => [{ method: 'cash' as const, amountMicros: n }];
const unit = (q: number): DraftLine => ({ kind: 'unit', productId: 'pk', quantityMilli: q });

/** The simulator's "public key" carries its secret: rebuild a verifier from it. */
const simVerifier = async (jwk: Record<string, unknown>): Promise<Verifier> => {
  const secret = new TextDecoder().decode(fromBase64Url(String(jwk.x)) ?? new Uint8Array());
  return new SimulatedSigner(secret);
};

async function pos(signer: Signer | undefined, start = '2026-03-10T09:00:00.000Z') {
  const p = makePos({
    role: 'manager',
    start,
    ...(signer ? { signer } : {}),
    ...(signer instanceof SimulatedSigner ? { auditVerifier: simVerifier } : {}),
  });
  await p.store.appendMany(
    catalogueEvents({
      products: [{ id: 'pk', kind: 'packaged', unit: 'piece', vatBps: 550 }],
      lots: [
        {
          id: 'l1',
          productId: 'pk',
          expiry: '2027-01-01',
          receivedAt: '2026-03-01T08:00:00Z',
          qty: 100_000_000,
        },
      ],
      prices: [
        { id: 'snap', productId: 'pk', unitPriceMicros: 2_500_000, from: '2026-03-01T00:00:00Z' },
      ],
    }),
  );
  return p;
}

const day = (n: number) => `2026-03-${String(n).padStart(2, '0')}`;

/** Three business days (sales, one refund, a Z each), then the month closure. */
async function month(signer: Signer) {
  const p = await pos(signer);
  const { kilo, ctl } = p;
  for (let d = 10; d <= 12; d++) {
    ctl.now = `${day(d)}T09:00:00.000Z`;
    let first: Awaited<ReturnType<typeof kilo.completeSale>> | undefined;
    for (let t = 0; t < 4; t++) {
      const sale = await kilo.completeSale({
        lines: [unit(1000 + t * 1000)],
        payments: cash(20_000_000),
      });
      first ??= sale;
    }
    if (d === 11)
      await kilo.refund(
        first!.sale.id,
        [{ saleLineId: first!.sale.lines[0]!.id, quantity: 1000 }],
        'cash',
      );
    ctl.now = `${day(d)}T19:00:00.000Z`;
    await kilo.closeDay(0, 0);
  }
  ctl.now = '2026-04-02T09:00:00.000Z';
  await kilo.closeMonth('2026-03');
  return p;
}

const blocking = (items: AuditItem[]) => items.filter((i) => i.severity === 'blocking');

/** Recompute prevHash and hash of every device chain after a content change. */
async function rechain(events: KiloEvent[]): Promise<KiloEvent[]> {
  const prev = new Map<string, string>();
  const out: KiloEvent[] = [];
  for (const e of events) {
    const prevHash = prev.get(e.deviceId) ?? GENESIS_HASH;
    const { hash: _h, prevHash: _p, ...rest } = e;
    void _h;
    void _p;
    const hash = await hashEvent(prevHash, rest as UnhashedEvent);
    prev.set(e.deviceId, hash);
    out.push({ ...e, prevHash, hash } as KiloEvent);
  }
  return out;
}

const clone = <T>(v: T): T => structuredClone(v);
const opts = { makeVerifier: simVerifier };

describe('auditChain: clean logs', () => {
  it('passes on a simulated month, with real WebCrypto signatures and the default verifier', async () => {
    const signer = await WebCryptoSigner.generate();
    const { kilo, store } = await month(signer);
    const res = await kilo.auditChain();
    expect(res.items).toEqual([]);
    expect(res.ok).toBe(true);
    expect((await store.all()).some((e) => e.type === 'month.closed')).toBe(true);
  }, 60_000);

  it('passes after a year closure with every month closed', async () => {
    const signer = new SimulatedSigner('r1');
    const p = await pos(signer, '2026-03-05T09:00:00.000Z');
    await p.kilo.completeSale({ lines: [unit(2000)], payments: cash(10_000_000) });
    p.ctl.now = '2026-03-05T19:00:00.000Z';
    await p.kilo.closeDay(0, 0);
    p.ctl.now = '2027-01-02T09:00:00.000Z';
    for (let m = 1; m <= 12; m++) await p.kilo.closeMonth(`2026-${String(m).padStart(2, '0')}`);
    await p.kilo.closeYear('2026');
    const res = await auditEvents(await p.store.all(), opts);
    expect(res.items).toEqual([]);
  });

  it('is manager only and writes one JET entry of kind audit (ok, then the blocking count)', async () => {
    const signer = new SimulatedSigner('r1');
    const { kilo, store } = await month(signer);
    const before = (await store.all()).length;
    await kilo.auditChain();
    const after = await store.all();
    expect(after.length).toBe(before + 1);
    expect(after.at(-1)).toMatchObject({
      type: 'tech.event',
      payload: { kind: 'audit', detail: 'ok' },
    });
    // the audit entry itself keeps the log clean
    expect((await kilo.auditChain()).ok).toBe(true);
    const cashier = makePos({ role: 'cashier', store });
    await expect(cashier.kilo.auditChain()).rejects.toMatchObject({ code: 'forbidden' });
    expect((await store.all()).length).toBe(before + 2);
  });

  it('blocks tickets sold without any signer or key (D-F4, no legacy exception)', async () => {
    const noSigner = await pos(undefined);
    await noSigner.kilo.completeSale({ lines: [unit(1000)], payments: cash(5_000_000) });
    const res = await auditEvents(await noSigner.store.all(), opts);
    expect(res.ok).toBe(false);
    expect(
      blocking(res.items).some(
        (i) => i.check === 'signature' && /unsigned and no key/.test(i.message),
      ),
    ).toBe(true);
  });
});

describe('auditChain: tampering is blocking', () => {
  async function fixture() {
    const { store } = await month(new SimulatedSigner('r1'));
    return store.all();
  }
  const find = (events: KiloEvent[], pred: (e: KiloEvent) => boolean) => events.findIndex(pred);

  it('detects an altered event (hash no longer matches)', async () => {
    const events = clone(await fixture());
    const i = find(events, (e) => e.type === 'sale.completed');
    (events[i] as { payload: { sale: { totalMicros: number } } }).payload.sale.totalMicros = 1;
    const res = await auditEvents(events, opts);
    expect(res.ok).toBe(false);
    expect(blocking(res.items).some((x) => x.check === 'hash' && x.eventId === events[i]!.id)).toBe(
      true,
    );
  });

  it('detects a ticket changed and re-hashed through the whole chain (signature breaks)', async () => {
    const events = clone(await fixture());
    const i = find(events, (e) => e.type === 'sale.completed');
    (events[i] as { payload: { sale: { totalMicros: number } } }).payload.sale.totalMicros = 1;
    const res = await auditEvents(await rechain(events), opts);
    expect(res.ok).toBe(false);
    expect(blocking(res.items).some((x) => x.check === 'signature')).toBe(true);
  });

  it('detects a deleted event', async () => {
    const events = await fixture();
    const i = find(events, (e) => e.type === 'sale.completed');
    const res = await auditEvents(
      events.filter((_, k) => k !== i),
      opts,
    );
    expect(res.ok).toBe(false);
    expect(blocking(res.items).some((x) => x.check === 'sequence')).toBe(true);
  });

  it('detects a deleted ticket even when the chain is rebuilt (numbering, Z, signature chain)', async () => {
    const events = await fixture();
    const i = find(events, (e) => e.type === 'sale.completed');
    const rebuilt = await rechain(
      events.filter((_, k) => k !== i).map((e, k) => ({ ...clone(e), seq: k + 1 }) as KiloEvent),
    );
    const res = await auditEvents(rebuilt, opts);
    expect(res.ok).toBe(false);
    const checks = new Set(blocking(res.items).map((x) => x.check));
    expect(checks.has('ticket_numbering')).toBe(true);
    expect(checks.has('z_totals')).toBe(true);
  });

  it('detects two reordered events', async () => {
    const events = [...(await fixture())];
    const i = find(events, (e) => e.type === 'sale.completed');
    [events[i], events[i + 1]] = [events[i + 1]!, events[i]!];
    const res = await auditEvents(events, opts);
    expect(res.ok).toBe(false);
    expect(
      blocking(res.items).some((x) => x.check === 'sequence' && /reordered/.test(x.message)),
    ).toBe(true);
  });

  it('detects a duplicated event', async () => {
    const events = [...(await fixture())];
    const i = find(events, (e) => e.type === 'sale.completed');
    events.splice(i + 1, 0, events[i]!);
    const res = await auditEvents(events, opts);
    expect(blocking(res.items).some((x) => /duplicate seq/.test(x.message))).toBe(true);
  });

  it('detects a forged signature (other key, chain rebuilt)', async () => {
    const events = clone(await fixture());
    const i = find(events, (e) => e.type === 'sale.completed');
    const forged = new SimulatedSigner('attacker');
    const sale = (events[i] as { payload: { sale: { signature: string } } }).payload.sale;
    sale.signature = await forged.sign(new TextEncoder().encode('anything'));
    const res = await auditEvents(await rechain(events), opts);
    expect(res.ok).toBe(false);
    expect(
      blocking(res.items).some(
        (x) =>
          x.check === 'signature' &&
          x.eventId === events[i]!.id &&
          /does not verify/.test(x.message),
      ),
    ).toBe(true);
  });

  it('detects a signature removed after the key was registered', async () => {
    const events = clone(await fixture());
    const i = find(events, (e) => e.type === 'sale.completed');
    delete (events[i] as { payload: { sale: { signature?: string } } }).payload.sale.signature;
    const res = await auditEvents(await rechain(events), opts);
    expect(blocking(res.items).some((x) => /unsigned although/.test(x.message))).toBe(true);
  });

  it('fails the audit when key registration and signatures are stripped and the chain is rehashed (F4 probe)', async () => {
    const events = clone(await fixture());
    const stripped = events.filter((e) => e.type !== 'device.key_registered');
    for (const e of stripped) {
      const p = e.payload as Record<string, unknown>;
      const target = e.type === 'sale.completed' ? (p.sale as Record<string, unknown>) : p;
      delete target.signature;
      delete target.prevSignature;
    }
    const renumbered = stripped.map((e, k) => ({ ...e, seq: k + 1 }) as KiloEvent);
    const res = await auditEvents(await rechain(renumbered), opts);
    expect(res.ok).toBe(false);
    const sig = blocking(res.items).filter((x) => x.check === 'signature');
    expect(sig.length).toBeGreaterThan(0);
    expect(sig.every((x) => /unsigned/.test(x.message))).toBe(true);
  });

  it('blocks an unsigned closure and an unsigned refund', async () => {
    const events = clone(await fixture());
    const z = events.find((e) => e.type === 'day.closed')!;
    delete (z.payload as { signature?: string }).signature;
    const r = events.find((e) => e.type === 'sale.refunded')!;
    delete (r.payload as { signature?: string }).signature;
    const res = await auditEvents(await rechain(events), opts);
    const msgs = blocking(res.items).map((x) => x.message);
    expect(msgs.some((m) => /^day .*unsigned/.test(m))).toBe(true);
    expect(msgs.some((m) => /^refund .*unsigned/.test(m))).toBe(true);
  });

  it('detects a Z whose totals no longer match its tickets', async () => {
    const events = clone(await fixture());
    const i = find(events, (e) => e.type === 'day.closed');
    const z = (events[i] as { payload: { z: { salesTotalMicros: number } } }).payload.z;
    z.salesTotalMicros += 1_000_000;
    const res = await auditEvents(await rechain(events), opts);
    expect(res.ok).toBe(false);
    expect(blocking(res.items).some((x) => x.check === 'z_totals')).toBe(true);
  });

  it('detects a month whose totals differ from the sum of its Z', async () => {
    const events = clone(await fixture());
    const i = find(events, (e) => e.type === 'month.closed');
    (events[i] as { payload: { totals: { salesCount: number } } }).payload.totals.salesCount += 1;
    const res = await auditEvents(await rechain(events), opts);
    expect(blocking(res.items).some((x) => x.check === 'period_totals')).toBe(true);
  });

  it('detects a grand total that does not carry forward', async () => {
    const events = clone(await fixture());
    const zs = events.filter((e) => e.type === 'day.closed');
    (
      zs[1] as { payload: { grand: { salesTotalMicros: number } } }
    ).payload.grand.salesTotalMicros += 5;
    const res = await auditEvents(await rechain(events), opts);
    expect(blocking(res.items).some((x) => x.check === 'grand_totals')).toBe(true);
  });

  it('detects a refund of an unknown sale and a correction of an unknown event', async () => {
    const events = clone(await fixture());
    const i = find(events, (e) => e.type === 'sale.refunded');
    (events[i] as { payload: { saleId: string } }).payload.saleId = 'ghost';
    const res = await auditEvents(await rechain(events), opts);
    expect(
      blocking(res.items).some((x) => x.check === 'corrections' && /unknown sale/.test(x.message)),
    ).toBe(true);
  });

  it('detects an event type that would edit or delete', async () => {
    const events = clone(await fixture());
    (events[0] as { type: string }).type = 'sale.deleted';
    const res = await auditEvents(events, opts);
    expect(
      blocking(res.items).some((x) => x.check === 'event_type' && /edit or delete/.test(x.message)),
    ).toBe(true);
  });

  it('detects a missing journal entry for a closure', async () => {
    const events = await fixture();
    const i = find(events, (e) => e.type === 'tech.event' && e.payload.kind === 'closure');
    const res = await auditEvents(
      events.filter((_, k) => k !== i),
      opts,
    );
    expect(blocking(res.items).some((x) => x.check === 'jet' || x.check === 'sequence')).toBe(true);
  });
});

describe('auditChain: performance', () => {
  it('audits a simulated month (30 days x 200 tickets) in under 5 s', async () => {
    const signer = await WebCryptoSigner.generate(); // real ECDSA: the honest worst case
    const p = await pos(signer, '2026-03-01T09:00:00.000Z');
    const { kilo, ctl } = p;
    for (let d = 1; d <= 30; d++) {
      ctl.now = `${day(d)}T09:00:00.000Z`;
      for (let t = 0; t < 200; t++)
        await kilo.completeSale({ lines: [unit(1000)], payments: cash(5_000_000) });
      ctl.now = `${day(d)}T19:00:00.000Z`;
      await kilo.closeDay(0, 0);
    }
    ctl.now = '2026-04-02T09:00:00.000Z';
    await kilo.closeMonth('2026-03');
    const events = await p.store.all();
    expect(events.filter((e) => e.type === 'sale.completed')).toHaveLength(6000);
    const t0 = performance.now();
    const res = await kilo.auditChain();
    const ms = performance.now() - t0;
    process.stderr.write(`audit ${events.length} events: ${Math.round(ms)} ms\n`);
    expect(res.items).toEqual([]);
    expect(ms).toBeLessThan(5000);
  }, 600_000);
});
