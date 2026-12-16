import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES } from '@kilo/core';
import { NO_SNAPSHOT } from './label-queue.js';
import { catalogueEvents, makePos } from './test-util.js';

const DAY = '2026-03-10T09:00:00.000Z';

async function setup(role: 'manager' | 'cashier' | 'receiver' = 'manager') {
  const p = makePos({ role, start: DAY });
  await p.store.appendMany(
    catalogueEvents({
      products: [
        { id: 'tom', kind: 'produce', unit: 'kg', vatBps: 550, category: 'F', name: 'Tomates' },
        { id: 'new', kind: 'bulk', unit: 'kg', vatBps: 550, category: 'V', name: 'Quinoa' },
        {
          id: 'pk',
          kind: 'packaged',
          unit: 'piece',
          vatBps: 550,
          category: 'E',
          name: 'Lentilles',
        },
      ],
      lots: [
        {
          id: 'tom1',
          productId: 'tom',
          expiry: '2026-03-20',
          receivedAt: '2026-03-09T08:00:00Z',
          qty: 9000,
        },
        {
          id: 'new1',
          productId: 'new',
          expiry: '2026-09-01',
          receivedAt: '2026-03-09T08:00:00Z',
          qty: 9000,
        },
        {
          id: 'pk1',
          productId: 'pk',
          expiry: '2026-09-01',
          receivedAt: '2026-03-09T08:00:00Z',
          qty: 9000,
        },
      ],
      prices: [
        {
          id: 'snap-tom',
          productId: 'tom',
          unitPriceMicros: 4_000_000,
          from: '2026-03-01T00:00:00Z',
        },
      ],
    }),
  );
  await p.store.appendMany(
    [
      ['tom', '12345'],
      ['new', '23456'],
    ].map(([productId, itemCode]) => ({
      type: 'product.updated' as const,
      actor: 'seed',
      payload: { productId: productId!, changes: { itemCode } },
    })),
  );
  return p;
}
type Ctx = Awaited<ReturnType<typeof setup>>;

const queue = (c: Ctx, status?: 'blocked' | 'ready' | 'printed') =>
  c.kilo.queries.printQueue(status ? { status } : {});
const cash = [{ method: 'cash' as const, amountMicros: 100_000_000 }];

/** Prints a weighed label of 1.234 kg of tomatoes at 4.00 EUR/kg (4.94 EUR on the label). */
async function printedWeighed(c: Ctx, netGrams = 1234) {
  const job = await c.kilo.queueWeighedLabel({ productId: 'tom', lotId: 'tom1', netGrams });
  const [b] = await c.kilo.printLabels([job.id]);
  return { job, ean: b!.document.ean13 as string };
}

describe('a price validation queues reprints of unsold printed labels', () => {
  it('queues a reprint at the new price for weighed and repack labels, never touching the records', async () => {
    const c = await setup();
    const { job, ean } = await printedWeighed(c);
    const repack = await c.kilo.queueRepackLabels({
      lotId: 'tom1',
      count: 5,
      netGrams: 500,
      ingredients: 'Tomates',
    });
    await c.kilo.printLabels([repack.id]);
    const firstBefore = JSON.stringify(await c.kilo.queries.printRecords(job.id));

    const snap = await c.kilo.setManualPrice('tom', 5_000_000);
    const reprints = (await queue(c, 'ready')).filter((j) => j.kind !== 'shelf');
    expect(reprints.map((j) => [j.kind, j.copies, j.netGrams, j.priceSnapshotId])).toEqual([
      ['weighed', 1, 1234, snap.id],
      ['repack', 5, 500, snap.id],
    ]);
    const [again] = await c.kilo.printLabels([reprints[0]!.id]);
    expect(again!.document).toMatchObject({
      priceToPayMicros: 6_170_000,
      unitPriceMicros: 5_000_000,
    });
    expect(again!.document.ean13).not.toBe(ean);
    // invariant 3: the first print record of the original job is byte for byte the same
    expect(JSON.stringify(await c.kilo.queries.printRecords(job.id))).toBe(firstBefore);
    expect((await c.kilo.queries.printRecords(job.id))[0]!.document!.priceToPayMicros).toBe(
      4_940_000,
    );
  });

  it('queues once: a second validation rebinds the waiting reprint instead of adding one', async () => {
    const c = await setup();
    await printedWeighed(c);
    await c.kilo.setManualPrice('tom', 5_000_000);
    const snap3 = await c.kilo.setManualPrice('tom', 6_000_000);
    const weighed = (await queue(c)).filter((j) => j.kind === 'weighed' && j.status !== 'printed');
    expect(weighed).toHaveLength(1);
    expect(weighed[0]!.priceSnapshotId).toBe(snap3.id);
  });

  it('skips a label whose EAN a sale line carries, and a lot without stock', async () => {
    const c = await setup();
    const sold = await printedWeighed(c, 1234);
    const gone = await c.kilo.queueWeighedLabel({ productId: 'tom', lotId: 'tom1', netGrams: 700 });
    await c.kilo.printLabels([gone.id]);
    await c.kilo.completeSale({
      lines: [{ kind: 'label_weight', productId: 'tom', grams: 1234, ean13: sold.ean }],
      payments: cash,
    });
    await c.kilo.setManualPrice('tom', 5_000_000);
    const q = (await queue(c, 'ready')).filter((j) => j.kind === 'weighed');
    expect(q.map((j) => j.netGrams)).toEqual([700]);

    // print the reprint, then draw the whole lot: nothing is left on the shelf to replace
    await c.kilo.printLabels([q[0]!.id]);
    await c.kilo.completeSale({
      lines: [{ kind: 'weight', productId: 'tom', grossGrams: 7766 }],
      payments: cash,
    });
    const before = (await queue(c)).length;
    await c.kilo.setManualPrice('tom', 6_000_000);
    const added = (await queue(c)).slice(before);
    expect(added.filter((j) => j.kind === 'weighed')).toEqual([]);
  });
});

describe('a scanned price-embedded label is charged at the current price', () => {
  it('charges the printed net weight at the current price and flags the outdated label', async () => {
    const c = await setup();
    const { ean } = await printedWeighed(c);
    const snap = await c.kilo.setManualPrice('tom', 5_000_000);
    const r = await c.kilo.completeSale({
      // the embedded price of the old label: 4.94 EUR
      lines: [{ kind: 'label_price', productId: 'tom', amountMicros: 4_940_000, ean13: ean }],
      payments: cash,
    });
    const line = r.sale.lines[0]!;
    expect(line).toMatchObject({
      kind: 'label_weight',
      totalMicros: 6_170_000,
      quantity: 1234,
      priceSnapshotId: snap.id,
      ean13: ean,
      labelPriceOutdated: true,
    });
    expect(line.allocations).toEqual([{ lotId: 'tom1', quantity: 1234 }]);
  });

  it('does not flag a label whose price is still the current one', async () => {
    const c = await setup();
    const { ean } = await printedWeighed(c);
    const r = await c.kilo.completeSale({
      lines: [{ kind: 'label_price', productId: 'tom', amountMicros: 4_940_000, ean13: ean }],
      payments: cash,
    });
    expect(r.sale.lines[0]!.totalMicros).toBe(4_940_000);
    expect(r.sale.lines[0]!.labelPriceOutdated).toBeUndefined();
  });

  it('flags a weight-embedded label priced differently from its print', async () => {
    const c = await setup();
    await c.kilo.setSetting('pos.weighedLayout', '2IIIIIWWWWWWC');
    const { ean } = await printedWeighed(c);
    await c.kilo.setManualPrice('tom', 5_000_000);
    const r = await c.kilo.completeSale({
      lines: [{ kind: 'label_weight', productId: 'tom', grams: 1234, ean13: ean }],
      payments: cash,
    });
    expect(r.sale.lines[0]).toMatchObject({ totalMicros: 6_170_000, labelPriceOutdated: true });
  });

  it('keeps the current behaviour without a print record, with another product, or no EAN', async () => {
    const c = await setup();
    const { ean } = await printedWeighed(c);
    await c.kilo.setManualPrice('tom', 5_000_000);
    const r = await c.kilo.completeSale({
      lines: [
        { kind: 'label_price', productId: 'tom', amountMicros: 4_940_000, ean13: '2123459049400' },
        { kind: 'label_price', productId: 'tom', amountMicros: 4_940_000 },
        { kind: 'label_price', productId: 'pk', amountMicros: 3_670_000, ean13: ean },
      ],
      payments: cash,
    });
    expect(r.sale.lines.map((l) => [l.kind, l.totalMicros, l.labelPriceOutdated])).toEqual([
      ['label_price', 4_940_000, undefined],
      ['label_price', 4_940_000, undefined],
      ['label_price', 3_670_000, undefined],
    ]);
    await expect(
      c.kilo.completeSale({
        lines: [{ kind: 'label_price', productId: 'tom', amountMicros: 10_000, ean13: 'abc' }],
        payments: cash,
      }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
  });
});

describe('a blocked label binds to a snapshot validated elsewhere', () => {
  it('binds at print time when the price arrived by sync without a binding', async () => {
    const c = await setup();
    await c.store.appendMany([
      {
        type: 'label.queued',
        actor: 'u1',
        payload: {
          job: {
            id: 'blocked1',
            templateId: DEFAULT_TEMPLATES.shelf.id,
            productId: 'new',
            priceSnapshotId: NO_SNAPSHOT,
            lotId: 'new1',
            status: 'queued',
          },
        },
      },
    ]);
    expect((await queue(c, 'blocked')).map((j) => j.id)).toEqual(['blocked1']);
    // another device validated the price: only price events reach this one
    await c.store.appendMany(
      catalogueEvents({
        products: [],
        lots: [],
        prices: [
          {
            id: 'snap-new',
            productId: 'new',
            unitPriceMicros: 7_000_000,
            from: '2026-03-01T00:00:00Z',
          },
        ],
      }),
    );
    expect((await queue(c, 'blocked')).map((j) => j.id)).toEqual(['blocked1']);
    const [b] = await c.kilo.printLabels(['blocked1']);
    expect(b!.document.priceSnapshotId).toBe('snap-new');
    expect((await c.store.all()).filter((e) => e.type === 'label.bound')).toHaveLength(1);
    expect(await queue(c, 'blocked')).toEqual([]);
  });

  it('still refuses a blocked job when the product has no validated price', async () => {
    const c = await setup();
    const job = await c.kilo.queueWeighedLabel({ productId: 'new', lotId: 'new1', netGrams: 800 });
    await expect(c.kilo.printLabels([job.id])).rejects.toMatchObject({ code: 'label_blocked' });
  });
});

describe('role on fillContainer (review R2-F4)', () => {
  it('lets a receiver and a manager fill, refuses a cashier', async () => {
    for (const [role, ok] of [
      ['receiver', true],
      ['manager', true],
      ['cashier', false],
    ] as const) {
      const c = await setup(role);
      const bin = await c.kilo.createContainer({ code: 'B1' });
      const fill = c.kilo.fillContainer({ containerId: bin.id, lotId: 'new1', qty: 1000 });
      if (ok) await expect(fill).resolves.toBeDefined();
      else await expect(fill).rejects.toMatchObject({ code: 'forbidden' });
    }
  });
});

describe('logo size in templates', () => {
  it('accepts 64 KiB and refuses more with template_invalid', async () => {
    const c = await setup();
    const withLogo = (n: number) => ({ ...DEFAULT_TEMPLATES.weighed, logo: 'x'.repeat(n) });
    await expect(c.kilo.saveLabelTemplate(withLogo(65_536))).resolves.toBeDefined();
    await expect(c.kilo.saveLabelTemplate(withLogo(65_537))).rejects.toMatchObject({
      code: 'template_invalid',
      data: { problems: ['logo_too_large'] },
    });
  });
});

describe('K-PRC-017 reprint grouping and printed-label lookup', () => {
  it('a reprint carries reprintOf, ordinary jobs null', async () => {
    const c = await setup();
    const { job } = await printedWeighed(c);
    const plain = await c.kilo.queueWeighedLabel({
      productId: 'tom',
      lotId: 'tom1',
      netGrams: 300,
    });
    await c.kilo.setManualPrice('tom', 5_000_000);
    const q = await queue(c);
    const reprint = q.find((j) => j.reprintOf === job.id);
    expect(reprint).toMatchObject({ kind: 'weighed', status: 'ready', netGrams: 1234 });
    expect(q.find((j) => j.id === job.id)!.reprintOf).toBeNull();
    expect(q.find((j) => j.id === plain.id)!.reprintOf).toBeNull();
  });

  it('printedLabel: known, outdated and unknown EAN', async () => {
    const c = await setup();
    const { job, ean } = await printedWeighed(c);
    const known = await c.kilo.queries.printedLabel(ean, 'tom');
    expect(known).toMatchObject({
      ean13: ean,
      jobId: job.id,
      snapshotId: 'snap-tom',
      netGrams: 1234,
      priceToPayMicros: 4_940_000,
      currentPriceToPayMicros: 4_940_000,
      outdated: false,
    });
    expect(typeof known!.printedAt).toBe('string');
    await c.kilo.setManualPrice('tom', 5_000_000);
    expect(await c.kilo.queries.printedLabel(ean, 'tom')).toMatchObject({
      priceToPayMicros: 4_940_000,
      currentPriceToPayMicros: 6_170_000,
      outdated: true,
    });
    expect(await c.kilo.queries.printedLabel('2123459049400', 'tom')).toBeNull();
    expect(await c.kilo.queries.printedLabel(ean, 'pk')).toBeNull();
  });
});
