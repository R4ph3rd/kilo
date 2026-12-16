// FISCAL: Z grand totals and signatures, month and year closures, device key, late Z.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  canonicalClosure,
  SimulatedSigner,
  verifyRecord,
  type DraftLine,
  type EventDraft,
  type Sale,
} from '@kilo/core';
import { MemoryEventStore } from '../memory-store.js';
import { KiloError } from './errors.js';
import { catalogueEvents, makePos } from './test-util.js';

const signer = new SimulatedSigner('register-1');
const cash = (n: number) => [{ method: 'cash' as const, amountMicros: n }];
const unit = (q: number): DraftLine => ({ kind: 'unit', productId: 'pk', quantityMilli: q });

async function setup(opts: { signer?: SimulatedSigner; role?: 'manager' | 'cashier' } = {}) {
  const p = makePos({
    role: opts.role ?? 'manager',
    start: '2026-03-10T09:00:00.000Z',
    ...(opts.signer === undefined && 'signer' in opts ? {} : { signer: opts.signer ?? signer }),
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
          qty: 1_000_000,
        },
      ],
      prices: [
        { id: 'snap', productId: 'pk', unitPriceMicros: 2_500_000, from: '2026-03-01T00:00:00Z' },
      ],
    }),
  );
  return p;
}

describe('device key', () => {
  it('registers the public key by event at the first command, once', async () => {
    const { kilo, store } = await setup();
    expect(await kilo.deviceKey()).not.toBeNull();
    await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    const regs = (await store.all()).filter((e) => e.type === 'device.key_registered');
    expect(regs).toHaveLength(1);
    expect(regs[0]!.payload).toMatchObject({
      deviceId: 'D',
      algorithm: 'ECDSA-P256-SHA256',
      publicKeyJwk: signer.publicKeyJwk,
    });
    const key = await kilo.deviceKey();
    expect(key?.publicKeyJwk).toEqual(signer.publicKeyJwk);
    // no private material in the event
    expect(JSON.stringify(regs[0]!.payload)).not.toMatch(/"d"/);
  });
  it('registers a new key when the signer changes, keeping the history', async () => {
    const a = await setup();
    await a.kilo.deviceKey();
    const { kilo } = makePos({ store: a.store, role: 'manager', signer: new SimulatedSigner('b') });
    await kilo.deviceKey();
    expect((await a.kilo.state()).deviceKeys.get('D')).toHaveLength(2);
  });
  it('writes nothing without a signer', async () => {
    const { kilo, store } = await setup({ signer: undefined });
    expect(await kilo.deviceKey()).toBeNull();
    expect((await store.all()).some((e) => e.type === 'device.key_registered')).toBe(false);
  });
});

describe('Z grand totals and signature', () => {
  it('each Z carries the perpetual grand totals and a signature chained to the previous', async () => {
    const { kilo, ctl, store } = await setup();
    await kilo.completeSale({ lines: [unit(2000)], payments: cash(5_000_000) });
    const z1 = await kilo.closeDay(0, 0);
    ctl.now = '2026-03-11T09:00:00.000Z';
    await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    const z2 = await kilo.closeDay(0, 0);
    const p1 = z1.event.payload as { grand: unknown; signature: string; prevSignature: string };
    const p2 = z2.event.payload as typeof p1;
    expect(p1.grand).toMatchObject({ salesCount: 1, salesTotalMicros: 5_000_000 });
    expect(p2.grand).toMatchObject({
      salesCount: 2,
      refundsCount: 0,
      salesTotalMicros: 7_500_000,
      netTotalMicros: 7_500_000,
    });
    expect(p1.prevSignature).toBe('');
    expect(p2.prevSignature).toBe(p1.signature);
    // the signature verifies over the canonical closure and the previous signature
    const { signature, prevSignature, ...body } = p2 as Record<string, unknown>;
    expect(
      await verifyRecord(
        signer,
        canonicalClosure('day', body),
        prevSignature as string,
        signature as string,
      ),
    ).toBe(true);
    expect(
      await verifyRecord(
        signer,
        canonicalClosure('day', { ...body, totalMicros: 1 }),
        prevSignature as string,
        signature as string,
      ),
    ).toBe(false);
    void store;
  });
  it('stays unsigned without a signer, and old unsigned Zs keep the chain valid', async () => {
    const { kilo, store } = await setup({ signer: undefined });
    await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    const z = await kilo.closeDay(0, 0);
    expect((z.event.payload as { signature?: string }).signature).toBeUndefined();
    expect((z.event.payload as { grand?: unknown }).grand).toBeDefined();
    const entries = await kilo.closures();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ kind: 'day', signed: false, status: 'closed' });
    void store;
  });
});

describe('closeMonth and closeYear', () => {
  async function marchWithTwoZs() {
    const p = await setup();
    await p.kilo.completeSale({ lines: [unit(2000)], payments: cash(5_000_000) });
    await p.kilo.closeDay(0, 0);
    p.ctl.now = '2026-03-11T09:00:00.000Z';
    await p.kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    await p.kilo.closeDay(0, 0);
    return p;
  }

  it('closes a finished month with signed totals and grand totals, chained to the last Z', async () => {
    const { kilo, ctl } = await marchWithTwoZs();
    ctl.now = '2026-04-01T08:00:00.000Z';
    const r = await kilo.closeMonth('2026-03');
    const p = r.event.payload as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(r.event.type).toBe('month.closed');
    expect(p.month).toBe('2026-03');
    expect(p.salesCount).toBe(2);
    expect(p.totals).toMatchObject({ salesCount: 2, salesTotalMicros: 7_500_000 });
    expect(p.grand).toMatchObject({ salesCount: 2, netTotalMicros: 7_500_000 });
    const entries = await kilo.closures();
    const lastZ = entries.filter((e) => e.kind === 'day').at(-1)!;
    expect(p.prevSignature).toBe(lastZ.signature);
    const { signature, prevSignature, ...body } = p;
    expect(
      await verifyRecord(signer, canonicalClosure('month', body), prevSignature, signature),
    ).toBe(true);
    expect(entries.map((e) => `${e.kind}:${e.period}`)).toEqual([
      'day:2026-03-10',
      'day:2026-03-11',
      'month:2026-03',
    ]);
    expect(entries.every((e) => e.signed)).toBe(true);
  });

  it('refuses a month with a day still to close, giving the dates', async () => {
    const { kilo, ctl } = await marchWithTwoZs();
    ctl.now = '2026-03-12T09:00:00.000Z';
    await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    ctl.now = '2026-04-02T09:00:00.000Z';
    const err = await kilo.closeMonth('2026-03').catch((e) => e);
    expect(err).toBeInstanceOf(KiloError);
    expect(err.code).toBe('missing_z');
    expect(err.data.dates).toEqual(['2026-03-12']);
    const open = await kilo.openPeriods();
    expect(open.find((o) => o.period === '2026-03')).toMatchObject({
      canClose: false,
      missingZDates: ['2026-03-12'],
    });
  });

  it('refuses a month that is not over, an already closed month, and a non manager', async () => {
    const { kilo, ctl, store } = await marchWithTwoZs();
    await expect(kilo.closeMonth('2026-03')).rejects.toMatchObject({ code: 'period_not_ended' });
    ctl.now = '2026-04-01T08:00:00.000Z';
    await kilo.closeMonth('2026-03');
    await expect(kilo.closeMonth('2026-03')).rejects.toMatchObject({ code: 'already_closed' });
    await expect(kilo.closeMonth('2026-3')).rejects.toMatchObject({ code: 'invalid_input' });
    const { kilo: cashier } = makePos({ store, role: 'cashier', signer });
    await expect(cashier.closeMonth('2026-02')).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('refuses closures without a signer', async () => {
    const { kilo, ctl } = await setup({ signer: undefined });
    ctl.now = '2026-04-01T08:00:00.000Z';
    await expect(kilo.closeMonth('2026-03')).rejects.toMatchObject({ code: 'signer_required' });
  });

  it('refuses a Z for a day of a closed month (month_already_closed), at any hour', async () => {
    const { kilo, ctl, store } = await marchWithTwoZs();
    // activity of 12 March synced from another moment: sale event on a closed month's day
    const sale: Sale = {
      id: 'late',
      at: '2026-03-12T10:00:00.000Z',
      lines: [],
      totalMicros: 1_000_000 as never,
      payments: [{ method: 'cash', amountMicros: 1_000_000 as never }],
      ticketNumber: 9,
      deviceId: 'D',
      businessDay: '2026-03-12',
    };
    ctl.now = '2026-04-01T08:00:00.000Z';
    await kilo.closeMonth('2026-03');
    await store.append({ type: 'sale.completed', actor: 'x', payload: { sale } });
    ctl.now = '2026-04-01T23:59:00.000Z';
    await expect(kilo.closeDay(0, 0, '2026-03-12')).rejects.toMatchObject({
      code: 'month_already_closed',
    });
  });

  it('closes a year after 12 closed months, and refuses it before', async () => {
    const { kilo, ctl } = await marchWithTwoZs();
    ctl.now = '2027-01-02T08:00:00.000Z';
    const err = await kilo.closeYear('2026').catch((e) => e);
    expect(err.code).toBe('months_not_closed');
    expect(err.data.dates).toContain('2026-01');
    for (let m = 1; m <= 12; m++) await kilo.closeMonth(`2026-${String(m).padStart(2, '0')}`);
    const y = await kilo.closeYear('2026');
    const py = y.event.payload as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(y.event.type).toBe('year.closed');
    expect(py.totals).toMatchObject({ salesCount: 2, salesTotalMicros: 7_500_000 });
    expect(py.grand).toMatchObject({ netTotalMicros: 7_500_000 });
    const { signature, prevSignature, ...body } = py;
    expect(
      await verifyRecord(signer, canonicalClosure('year', body), prevSignature, signature),
    ).toBe(true);
    await expect(kilo.closeYear('2026')).rejects.toMatchObject({ code: 'already_closed' });
    // a Z for a day of a closed year is refused too
    expect((await kilo.openPeriods()).some((o) => o.period === '2026')).toBe(false);
  });
});

/* eslint-disable @typescript-eslint/no-explicit-any */
describe('closing_vectors.json replayed through the db commands', () => {
  const cases = (
    JSON.parse(
      readFileSync(
        new URL('../../../../analytics/fixtures/closing_vectors.json', import.meta.url),
        'utf8',
      ),
    ) as any[]
  ).filter(
    (c) =>
      (c.kind === 'month_closure' || c.kind === 'year_closure') &&
      c.inputs.priorGrandTotals.netMicros === 0,
  );

  it('has month and year cases to replay', () => {
    expect(cases.length).toBeGreaterThanOrEqual(9);
    expect(cases.some((c) => c.kind === 'year_closure')).toBe(true);
  });

  it.each(cases.map((c) => [c.id, c] as const))('%s', async (_id, c) => {
    let ctl = { now: '2026-01-01T00:00:00.000Z' };
    let n = 0;
    const store = new MemoryEventStore({
      storeId: 'S',
      deviceId: 'D',
      now: () => ctl.now,
      newId: () => `e${++n}`,
    });
    const pos = makePos({ store, role: 'manager', signer });
    const kilo = pos.kilo;
    ctl = pos.ctl;
    ctl.now = '2026-01-01T00:00:00.000Z';
    await store.append({
      type: 'settings.changed',
      actor: 'seed',
      payload: { key: 'store.name', value: 'Boutique test' },
    } as EventDraft);
    const sale = (day: string, at: string, t: any, i: number): EventDraft =>
      ({
        type: 'sale.completed',
        actor: 'x',
        payload: {
          sale: {
            id: `s-${day}-${i}`,
            at,
            lines: [],
            totalMicros: t.totalMicros,
            payments: t.payments,
            ...(t.changeMicros !== undefined ? { changeMicros: t.changeMicros } : {}),
            ...(t.vat ? { vat: t.vat } : {}),
            ticketNumber: t.number,
            deviceId: 'D',
            businessDay: day,
          },
        },
      }) as EventDraft;
    const refund = (day: string, at: string, r: any, i: number): EventDraft =>
      ({
        type: 'sale.refunded',
        actor: 'x',
        payload: {
          refundId: `r-${day}-${i}`,
          saleId: 'none',
          lines: [],
          totalMicros: r.amountMicros,
          ...(r.method ? { method: r.method } : {}),
          ...(r.vat ? { vat: r.vat } : {}),
          businessDay: day,
          deviceId: 'D',
        },
      }) as EventDraft;

    const i = c.inputs;
    const zDays = new Set<string>(i.days.map((d: any) => d.businessDate));
    for (const d of i.days) {
      ctl.now = `${d.businessDate}T10:00:00.000Z`;
      for (const [k, t] of d.tickets.entries())
        await store.append(sale(d.businessDate, ctl.now, t, k));
      for (const [k, r] of d.refunds.entries())
        await store.append(refund(d.businessDate, ctl.now, r, k));
      ctl.now = d.closedAt;
      await kilo.closeDay(0, 0, d.businessDate);
    }
    // a business day that needs a Z but has none: activity only
    for (const od of (i.openDays ?? []).filter((d: string) => !zDays.has(d)))
      await store.append(
        sale(
          od,
          `${od}T10:00:00.000Z`,
          {
            number: 1,
            totalMicros: 1_000_000,
            payments: [{ method: 'cash', amountMicros: 1_000_000 }],
          },
          0,
        ),
      );
    const after =
      i.closure.kind === 'month' ? '2028-01-05T08:00:00.000Z' : '2028-01-05T08:00:00.000Z';
    ctl.now = after;
    for (const m of i.closedMonths ?? []) await kilo.closeMonth(m);
    const target = i.closure.period as string;
    const run = () =>
      i.closure.kind === 'month' ? kilo.closeMonth(target) : kilo.closeYear(target);
    if ((i.closedPeriods ?? []).includes(target)) await run();

    if (c.expected.error) {
      const err = await run().catch((e) => e);
      expect(err.code).toBe(c.expected.error);
      if (c.expected.missingDates) expect(err.data.dates).toEqual(c.expected.missingDates);
      return;
    }
    const r = await run();
    expect(r.closure).toEqual(c.expected);
    const p = r.event.payload as any;
    expect({
      salesMicros: p.grand.salesTotalMicros,
      refundsMicros: p.grand.refundsTotalMicros,
      netMicros: p.grand.netTotalMicros,
    }).toEqual(c.expected.grandTotals);
    expect(p.totals.netTotalMicros).toBe(c.expected.netTotalMicros);
    expect(p.totals.byVat).toEqual(c.expected.byVat);
    expect(p.signature).toBeTruthy();
  });
});
