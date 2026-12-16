import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { EventDraft, TicketDraft, DraftLine } from '@kilo/core';
import { MemoryDraftStore } from '../drafts.js';
import { makePos } from './test-util.js';

// Replay of analytics/fixtures/sales_day.json (K-ANA-003).
const FIXTURE = resolve(__dirname, '../../../../analytics/fixtures/sales_day.json');
const present = existsSync(FIXTURE);
if (!present)
  console.warn(`sales_day.json missing at ${FIXTURE}: replay test skipped (K-ANA-003 not merged)`);

/* eslint-disable @typescript-eslint/no-explicit-any */
function toDraft(t: any): TicketDraft {
  const lines: DraftLine[] = t.lines.map((l: any): DraftLine => {
    const disc = l.discount ? { discount: l.discount } : {};
    const snap = l.snapshotId ? { snapshotId: l.snapshotId } : {};
    switch (l.kind) {
      case 'unit':
        return {
          kind: 'unit',
          productId: l.productId,
          quantityMilli: l.quantityMilli,
          ...snap,
          ...disc,
        };
      case 'weight':
        return {
          kind: 'weight',
          productId: l.productId,
          grossGrams: l.grossGrams,
          tareGrams: l.tareGrams,
          ...snap,
          ...disc,
        };
      case 'label_weight':
        return { kind: 'label_weight', productId: l.productId, grams: l.grams, ...snap, ...disc };
      case 'label_price':
        return {
          kind: 'label_price',
          productId: l.productId,
          amountMicros: l.amountMicros,
          ...disc,
        };
      default:
        return {
          kind: 'free',
          categoryId: l.categoryId,
          amountMicros: l.amountMicros,
          vatBps: l.vatBps,
          ...disc,
        };
    }
  });
  return {
    lines,
    cancelledLineIndexes: t.cancelledLineIndexes,
    ...(t.discount ? { discount: t.discount } : {}),
    payments: t.payments,
  };
}

describe.skipIf(!present)('sales_day.json replay', () => {
  it('reproduces tickets, refunds, Z and stock', async () => {
    const fx: any = JSON.parse(readFileSync(FIXTURE, 'utf8'));
    const { kilo, store, ctl } = makePos({
      role: 'manager',
      deviceId: fx.deviceId,
      start: fx.tickets[0].validatedAt,
    });
    const seed: EventDraft[] = [
      {
        type: 'settings.changed',
        actor: 'seed',
        payload: { key: 'store.name', value: 'Boutique test' },
      },
    ];
    for (const p of fx.catalogue.products) {
      const isBin = fx.catalogue.bins.some((b: any) => b.productId === p.id);
      seed.push({
        type: 'product.created',
        actor: 'seed',
        payload: {
          product: {
            id: p.id,
            name: p.name,
            category: p.categoryId,
            kind: isBin ? 'bulk' : p.saleUnit === 'kg' ? 'produce' : 'packaged',
            saleUnit: p.saleUnit === 'kg' ? 'kg' : 'piece',
            vatBps: p.vatBps,
            allergens: [],
            defaultOrigin: null,
            dlcKind: 'none',
          },
        },
      });
      for (const sn of p.priceSnapshots) {
        seed.push({
          type: 'price.proposed',
          actor: 'seed',
          payload: {
            proposalId: `prop-${sn.id}`,
            productId: p.id,
            costMicros: 0 as never,
            priceTtcMicros: sn.priceMicros,
            unitPriceMicros: sn.priceMicros,
            origin: sn.origin,
          },
        });
        seed.push({
          type: 'price.validated',
          actor: 'seed',
          payload: {
            proposalId: `prop-${sn.id}`,
            snapshotId: sn.id,
            productId: p.id,
            validFrom: sn.effectiveFrom,
          },
        });
      }
    }
    for (const l of fx.catalogue.lots) {
      seed.push({
        type: 'lot.created',
        actor: 'seed',
        payload: {
          lot: {
            id: l.id,
            productId: l.productId,
            supplierProductId: 'sp',
            lotNumber: l.id,
            internal: false,
            expiry: l.expiry,
            expiryKind: l.expiryKind,
            origin: null,
            receivedAt: l.receivedAt,
            deliveryId: null,
          },
        },
      });
      seed.push({
        type: 'stock.moved',
        actor: 'seed',
        payload: {
          lotId: l.id,
          productId: l.productId,
          quantity: l.openingQty,
          reason: 'reception',
          refId: null,
        },
      });
    }
    for (const b of fx.catalogue.bins) {
      seed.push({
        type: 'container.created',
        actor: 'seed',
        payload: { container: { id: b.id, qrCode: b.id, productId: b.productId } },
      });
    }
    await store.appendMany(seed);

    type Ev = { at: string; kind: 'ticket' | 'refund' | 'fill'; data: any };
    const timeline: Ev[] = [
      ...fx.tickets.map((t: any) => ({ at: t.validatedAt, kind: 'ticket' as const, data: t })),
      ...fx.refunds.map((r: any) => ({ at: r.at, kind: 'refund' as const, data: r })),
      ...fx.catalogue.bins.flatMap((b: any) =>
        b.fills.map((f: any) => ({ at: f.at, kind: 'fill' as const, data: { bin: b.id, ...f } })),
      ),
    ].sort((a, b) =>
      a.at < b.at
        ? -1
        : a.at > b.at
          ? 1
          : a.kind === 'fill'
            ? -1
            : b.kind === 'fill'
              ? 1
              : a.kind === 'ticket'
                ? -1
                : 1,
    );

    const drafts = new MemoryDraftStore();
    const byNumber = new Map<number, { saleId: string; lineIds: (string | null)[] }>();
    for (const ev of timeline) {
      ctl.now = ev.at;
      if (ev.kind === 'fill') {
        await kilo.fillContainer({
          containerId: ev.data.bin,
          lotId: ev.data.lotId,
          qty: ev.data.quantity,
        });
      } else if (ev.kind === 'ticket') {
        const t = ev.data;
        let draft = toDraft(t);
        if (t.held) {
          const h = await drafts.hold(draft);
          draft = (await drafts.resume(h.id)) as TicketDraft;
        }
        const r = await kilo.completeSale(draft);
        const e = t.expected;
        expect(r.sale.ticketNumber, t.id).toBe(t.number);
        expect(r.sale.totalMicros, t.id).toBe(e.totalMicros);
        expect(r.sale.changeMicros, t.id).toBe(e.changeMicros);
        expect(r.sale.vat, t.id).toEqual(e.vat);
        const totals = t.lines.map((_: any, i: number) => {
          const id = r.lineIds[i];
          const l = id ? r.sale.lines.find((x) => x.id === id) : r.sale.cancelledLines?.[0];
          return l;
        });
        // line totals of active lines
        r.lineIds.forEach((id, i) => {
          if (id)
            expect(r.sale.lines.find((x) => x.id === id)!.totalMicros, `${t.id}#${i}`).toBe(
              e.lineTotalsMicros[i],
            );
        });
        void totals;
        const paid = (await kilo.queries.refundableLines(r.sale.id))!;
        r.lineIds.forEach((id, i) => {
          const row = id ? paid.find((p) => p.saleLineId === id)! : null;
          expect(row ? row.paidTotalMicros : 0, `${t.id} paid#${i}`).toBe(
            e.paidLineTotalsMicros[i],
          );
        });
        const alloc = r.lineIds.flatMap((id, i) =>
          id
            ? r.sale.lines
                .find((x) => x.id === id)!
                .allocations.map((a) => ({
                  lineIndex: i,
                  lotId: a.lotId,
                  quantity: a.quantity,
                  ...(a.oversold ? { oversold: true } : {}),
                }))
            : [],
        );
        expect(alloc, `${t.id} allocations`).toEqual(e.allocations);
        byNumber.set(t.number, { saleId: r.sale.id, lineIds: r.lineIds });
      } else {
        const rf = ev.data;
        const ref = byNumber.get(rf.ticketNumber)!;
        const res = await kilo.refund(
          ref.saleId,
          rf.lines.map((l: any) => ({
            saleLineId: ref.lineIds[l.lineIndex]!,
            quantity: l.quantity,
          })),
          rf.method,
        );
        const p = res.event.payload as any;
        expect(p.totalMicros, rf.id).toBe(rf.amountMicros);
        expect(
          p.lines.map((l: any) => l.amountMicros),
          rf.id,
        ).toEqual(rf.lines.map((l: any) => l.amountMicros));
        expect(p.vat, rf.id).toEqual(rf.vat);
      }
    }

    ctl.now = '2026-11-17T19:45:00Z';
    const preview = await kilo.queries.zPreview(fx.businessDate, fx.openingFloatMicros);
    const closed = await kilo.closeDay(fx.expectedZ.countedCashMicros, fx.openingFloatMicros);
    expect(closed.day).toBe(fx.businessDate);
    expect(closed.z).toEqual(preview);
    const { byVatSales, byVatRefunds, countedCashMicros, cashGapMicros, ...zExpected } =
      fx.expectedZ;
    void byVatSales;
    void byVatRefunds;
    void countedCashMicros;
    void cashGapMicros;
    expect(closed.z).toMatchObject(zExpected);
    expect(closed.cashGapMicros).toBe(0);
    const payload = closed.event.payload as any;
    expect(payload.countedCashMicros).toBe(fx.expectedZ.countedCashMicros);
    expect(payload.cashGapMicros).toBe(0);
    expect(payload.headHash).toMatch(/^[0-9a-f]{64}$/);

    const st = await kilo.state();
    for (const [lot, qty] of Object.entries(fx.expectedStockAfter))
      expect(st.stockByLot.get(lot), lot).toBe(qty);
    expect((await store.verify()).ok).toBe(true);
    // a second Z for the same day is rejected
    await expect(kilo.closeDay(0, 0, fx.businessDate)).rejects.toMatchObject({
      code: 'day_already_closed',
    });
  });
});
