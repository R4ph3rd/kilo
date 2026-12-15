import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES, validateEventPayload, type KiloEvent } from '@kilo/core';
import { KiloError } from './errors.js';
import { NO_SNAPSHOT } from './label-queue.js';
import { KiloState } from './state.js';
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

/** An M1-style job: queued while the product had no price, snapshot id `pending`. */
async function queueM1Job(c: Ctx, productId: string, lotId: string, id = `m1-${productId}`) {
  await c.store.appendMany([
    {
      type: 'label.queued',
      actor: 'u1',
      payload: {
        job: {
          id,
          templateId: 'shelf-default',
          productId,
          priceSnapshotId: NO_SNAPSHOT,
          lotId,
          status: 'queued',
        },
      },
    },
  ]);
  return id;
}

const queue = (c: Ctx, status?: 'blocked' | 'ready' | 'printed') =>
  c.kilo.queries.printQueue(status ? { status } : {});

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    if (e instanceof KiloError) return e.code;
    throw e;
  }
  return 'no error';
}

describe('print queue and blocked labels', () => {
  it('an M1 job without snapshot is blocked, then bound and printable once the price is validated', async () => {
    const c = await setup();
    const id = await queueM1Job(c, 'new', 'new1');
    const [job] = await queue(c);
    expect(job).toMatchObject({
      id,
      kind: 'shelf',
      status: 'blocked',
      reason: 'prix à valider',
      copies: 1,
    });
    expect(job!.priceSnapshotId).toBe(NO_SNAPSHOT);

    let err: unknown;
    await c.kilo.printLabels([id]).catch((e) => (err = e));
    expect(err).toBeInstanceOf(KiloError);
    expect((err as KiloError).code).toBe('label_blocked');
    expect((err as KiloError).data?.jobIds).toEqual([id]);
    expect((await c.store.all()).some((e) => e.type === 'label.printed')).toBe(false);

    const snap = await c.kilo.setManualPrice('new', 6_500_000);
    const after = await queue(c);
    // The blocked job is bound; the redo of the shelf label is not duplicated.
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id, status: 'ready', reason: null, priceSnapshotId: snap.id });

    const batches = await c.kilo.printLabels([id]);
    expect(batches).toHaveLength(1);
    expect(batches[0]!.document).toMatchObject({
      kind: 'shelf',
      priceSnapshotId: snap.id,
      unitPriceMicros: 6_500_000,
      name: 'Quinoa',
    });
    expect((await queue(c))[0]!.status).toBe('printed');
  });

  it('accept and adjust a proposal also bind blocked jobs', async () => {
    const c = await setup();
    const a = await queueM1Job(c, 'new', 'new1');
    const b = await queueM1Job(c, 'pk', 'pk1');
    await c.store.appendMany([
      {
        type: 'price.proposed',
        actor: 'u1',
        payload: {
          proposalId: 'pa',
          productId: 'new',
          costMicros: 3_000_000 as never,
          priceTtcMicros: 5_000_000 as never,
          unitPriceMicros: 5_000_000 as never,
          origin: 'delivery',
        },
      },
      {
        type: 'price.proposed',
        actor: 'u1',
        payload: {
          proposalId: 'pb',
          productId: 'pk',
          costMicros: 1_000_000 as never,
          priceTtcMicros: 2_000_000 as never,
          unitPriceMicros: 2_000_000 as never,
          origin: 'delivery',
        },
      },
    ]);
    const sa = await c.kilo.acceptProposal('pa');
    const sb = await c.kilo.adjustProposal('pb', 2_500_000);
    const q = await queue(c);
    expect(q.find((j) => j.id === a)).toMatchObject({ status: 'ready', priceSnapshotId: sa.id });
    expect(q.find((j) => j.id === b)).toMatchObject({ status: 'ready', priceSnapshotId: sb.id });
    expect(q.filter((j) => j.productId === 'new')).toHaveLength(1);
    expect(q.filter((j) => j.productId === 'pk')).toHaveLength(1);
  });

  it('a price validated for a product with no queued label queues one shelf label to redo, once', async () => {
    const c = await setup();
    await c.kilo.setManualPrice('tom', 4_500_000);
    await c.kilo.setManualPrice('tom', 4_800_000);
    const q = await queue(c);
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ kind: 'shelf', status: 'ready', lotId: null });
    // the unprinted redo follows the latest price, not an obsolete one
    const [b] = await c.kilo.printLabels([q[0]!.id]);
    expect(b!.document.unitPriceMicros).toBe(4_800_000);
  });

  it('a delivery label uses the snapshot in force, or is blocked when there is none', async () => {
    const c = await setup();
    const supplier = await c.kilo.createSupplier({ name: 'S' });
    const sp = async (productId: string) =>
      c.kilo.createSupplierProduct({
        supplierId: supplier.id,
        productId,
        packSizeGrams: 10_000,
        purchasePriceHtMicros: 20_000_000,
      });
    const d = await c.kilo.openDelivery({
      supplierId: supplier.id,
      number: 'BL1',
      date: '2026-03-10',
    });
    for (const pid of ['tom', 'new'])
      await c.kilo.addLine(d.id, {
        supplierProductId: (await sp(pid)).id,
        packCount: 1,
        priceMicros: 20_000_000,
        expiry: '2026-12-31',
        lotNumber: `L-${pid}`,
      });
    expect((await c.kilo.validateDelivery(d.id)).ok).toBe(true);
    const q = await queue(c);
    expect(q.find((j) => j.productId === 'tom')).toMatchObject({
      status: 'ready',
      priceSnapshotId: 'snap-tom',
    });
    expect(q.find((j) => j.productId === 'new')).toMatchObject({
      status: 'blocked',
      priceSnapshotId: NO_SNAPSHOT,
    });
  });

  it('printing is all or nothing and refuses a printed job', async () => {
    const c = await setup();
    const blocked = await queueM1Job(c, 'new', 'new1');
    await c.kilo.setManualPrice('tom', 4_100_000);
    const ready = (await queue(c, 'ready'))[0]!.id;
    await c.kilo.setManualPrice('new', 6_000_000); // unblocks `blocked`
    const m = await queueM1Job(c, 'pk', 'pk1', 'still-blocked');
    expect(await code(c.kilo.printLabels([ready, m]))).toBe('label_blocked');
    expect((await c.store.all()).filter((e) => e.type === 'label.printed')).toHaveLength(0);
    await c.kilo.printLabels([ready, blocked]);
    expect(await code(c.kilo.printLabels([ready]))).toBe('invalid_input');
  });

  it('the role must be allowed to print', async () => {
    const c = await setup('cashier');
    // Cashiers print, reprint and weigh at the shelf (spec: "pesée, impression d'étiquettes")...
    const id = await queueM1Job(c, 'tom', 'tom1');
    await c.store.appendMany([
      { type: 'label.bound', actor: 'u1', payload: { jobId: id, snapshotId: 'snap-tom' } },
    ]);
    const [printed] = await c.kilo.printLabels([id]);
    expect(printed).toBeTruthy();
    expect((await c.kilo.reprint(id)).template).toBeTruthy();
    const weighed = await c.kilo.queueWeighedLabel({
      productId: 'tom',
      lotId: 'tom1',
      netGrams: 500,
    });
    expect(weighed).toBeTruthy();
    // ...but only managers save templates.
    expect(await code(c.kilo.saveLabelTemplate(DEFAULT_TEMPLATES.shelf))).toBe('forbidden');
    const r = await setup('receiver');
    const rid = await queueM1Job(r, 'tom', 'tom1');
    await r.store.appendMany([
      { type: 'label.bound', actor: 'u1', payload: { jobId: rid, snapshotId: 'snap-tom' } },
    ]);
    expect(await r.kilo.printLabels([rid])).toHaveLength(1);
  });
});

describe('printed snapshots (invariant 3)', () => {
  it('print, validate a new price, reprint: the reprint shows the original price; a new job shows the new one', async () => {
    const c = await setup();
    const id = await queueM1Job(c, 'tom', 'tom1');
    await c.store.appendMany([
      { type: 'label.bound', actor: 'u1', payload: { jobId: id, snapshotId: 'snap-tom' } },
    ]);
    const [first] = await c.kilo.printLabels([id]);
    expect(first!.document).toMatchObject({
      priceSnapshotId: 'snap-tom',
      unitPriceMicros: 4_000_000,
    });

    const newer = await c.kilo.setManualPrice('tom', 5_000_000);
    const again = await c.kilo.reprint(id);
    expect(again.reprint).toBe(true);
    expect(again.document).toEqual(first!.document);
    expect(again.document.priceSnapshotId).toBe('snap-tom');

    const fresh = (await queue(c, 'ready')).find((j) => j.productId === 'tom')!;
    expect(fresh.id).not.toBe(id);
    expect(fresh.priceSnapshotId).toBe(newer.id);
    const [second] = await c.kilo.printLabels([fresh.id]);
    expect(second!.document.unitPriceMicros).toBe(5_000_000);

    const printed = (await c.store.all()).filter((e) => e.type === 'label.printed');
    expect(printed).toHaveLength(3);
    const records = await c.kilo.queries.printRecords(id);
    expect(records.map((r) => [r.reprint, r.snapshotId])).toEqual([
      [false, 'snap-tom'],
      [true, 'snap-tom'],
    ]);
    // the printed job is never re-bound by a later validation
    expect((await queue(c)).find((j) => j.id === id)).toMatchObject({
      status: 'printed',
      priceSnapshotId: 'snap-tom',
    });
  });

  it('a reprint of a job never printed is refused; a reprint keeps the template of the first print', async () => {
    const c = await setup();
    await c.kilo.setManualPrice('tom', 4_100_000);
    const id = (await queue(c))[0]!.id;
    expect(await code(c.kilo.reprint(id))).toBe('label_not_printed');
    await c.kilo.printLabels([id]);
    await c.kilo.saveLabelTemplate({
      ...DEFAULT_TEMPLATES.shelf,
      paper: { widthMm: 100, heightMm: 50 },
    });
    const r = await c.kilo.reprint(id);
    expect(r.template.paper).toEqual(DEFAULT_TEMPLATES.shelf.paper);
  });

  it('label.printed keeps the rendered values and replays to the same queue', async () => {
    const c = await setup();
    await c.kilo.setManualPrice('tom', 4_100_000);
    const id = (await queue(c))[0]!.id;
    await c.kilo.printLabels([id]);
    await c.kilo.reprint(id);
    const events = (await c.store.since(0)).events as KiloEvent[];
    const e = events.find((x) => x.type === 'label.printed')!;
    expect(e.type === 'label.printed' && e.payload.document?.name).toBe('Tomates');
    expect(e.type === 'label.printed' && e.payload.snapshotId).toBeTruthy();
    expect(KiloState.rebuild(events).toJSON()).toEqual((await c.kilo.state()).toJSON());
  });
});

describe('replay order', () => {
  it('bound and printed events arriving before the job give the same projection', async () => {
    const c = await setup();
    const id = await queueM1Job(c, 'new', 'new1');
    await c.kilo.setManualPrice('new', 6_000_000);
    await c.kilo.printLabels([id]);
    await c.kilo.saveLabelTemplate({ ...DEFAULT_TEMPLATES.shelf, fontScalePermille: 1200 });
    const events = (await c.store.since(0)).events as KiloEvent[];
    const ref = KiloState.rebuild(events).toJSON();
    const reversed = KiloState.rebuild([...events].reverse()).toJSON();
    const strip = (j: unknown) => {
      const o = { ...(j as Record<string, unknown>) };
      delete o.eventCount;
      return o;
    };
    // Labels projection parts do not depend on arrival order.
    const pick = (j: unknown) => {
      const o = strip(j) as Record<string, unknown>;
      return {
        jobs: o.printJobs,
        bindings: o.labelBindings,
        records: o.printRecords,
        templates: o.labelTemplates,
      };
    };
    expect(pick(reversed)).toEqual(pick(ref));
    const dup = KiloState.rebuild([...events, ...events]).toJSON();
    expect(pick(dup)).toEqual(pick(ref));
  });
});

describe('templates', () => {
  it('refuses a template without the mandatory fields and names them', async () => {
    const c = await setup();
    let err: unknown;
    await c.kilo
      .saveLabelTemplate({ ...DEFAULT_TEMPLATES.weighed, fields: ['name', 'ean13'] })
      .catch((e) => (err = e));
    expect((err as KiloError).code).toBe('template_invalid');
    expect((err as KiloError).data?.missing).toEqual(
      expect.arrayContaining(['netWeight', 'pricePerKg', 'priceToPay', 'expiry', 'lot']),
    );
    expect(
      await code(c.kilo.saveLabelTemplate({ ...DEFAULT_TEMPLATES.shelf, fontScalePermille: 5 })),
    ).toBe('template_invalid');
    expect((await c.store.all()).some((e) => e.type === 'label_template.saved')).toBe(false);
  });

  it('stores an edited template, used for the next print; defaults otherwise; manager only', async () => {
    const c = await setup();
    expect(await c.kilo.queries.labelTemplates()).toEqual(DEFAULT_TEMPLATES);
    const edited = {
      ...DEFAULT_TEMPLATES.shelf,
      paper: { widthMm: 80, heightMm: 40 },
      logo: 'data:image/png;base64,AA==',
    };
    await c.kilo.saveLabelTemplate(edited);
    const n = (await c.store.all()).length;
    await c.kilo.saveLabelTemplate(edited); // same template: nothing written
    expect((await c.store.all()).length).toBe(n);
    expect((await c.kilo.queries.labelTemplates()).shelf).toEqual(edited);
    await c.kilo.setManualPrice('tom', 4_100_000);
    const [b] = await c.kilo.printLabels([(await queue(c))[0]!.id]);
    expect(b!.template.paper).toEqual({ widthMm: 80, heightMm: 40 });
    const r = await setup('receiver');
    expect(await code(r.kilo.saveLabelTemplate(edited))).toBe('forbidden');
  });

  it('a shelf template needs the bin QR once a bin holds the product', async () => {
    const c = await setup();
    const noQr = {
      ...DEFAULT_TEMPLATES.shelf,
      fields: DEFAULT_TEMPLATES.shelf.fields.filter((f) => f !== 'binQr'),
    };
    await c.kilo.saveLabelTemplate(noQr); // no bin yet: accepted
    const bin = await c.kilo.createContainer({ code: 'BIN7' });
    await c.kilo.fillContainer({ containerId: bin.id, lotId: 'tom1', qty: 1000 });
    expect(await code(c.kilo.saveLabelTemplate(noQr))).toBe('template_invalid');
    await c.kilo.saveLabelTemplate(DEFAULT_TEMPLATES.shelf);
    // the bin QR of the product is printed on its shelf label
    await c.kilo.setManualPrice('tom', 4_100_000);
    const [b] = await c.kilo.printLabels([(await queue(c))[0]!.id]);
    expect(b!.document.binQr).toBe('kilo:bin:BIN7');
  });
});

describe('weighing at the shelf and repack', () => {
  it('queues a weighed label with the grams as read and prints the price to pay', async () => {
    const c = await setup();
    const job = await c.kilo.queueWeighedLabel({ productId: 'tom', lotId: 'tom1', netGrams: 1234 });
    expect(job).toMatchObject({
      kind: 'weighed',
      netGrams: 1234,
      priceSnapshotId: 'snap-tom',
      copies: 1,
    });
    const [b] = await c.kilo.printLabels([job.id]);
    expect(b!.document).toMatchObject({
      kind: 'weighed',
      netGrams: 1234,
      unitPriceMicros: 4_000_000,
      priceToPayMicros: 4_940_000, // 1.234 kg x 4.00 = 4.936 -> 4.94
      lotNumber: 'tom1',
    });
    expect(b!.document.ean13).toMatch(/^2123450\d{5}\d$/);
  });

  it('weighed label follows the weighed layout setting (weight or price embedded)', async () => {
    const c = await setup();
    const job = await c.kilo.queueWeighedLabel({ productId: 'tom', lotId: 'tom1', netGrams: 1234 });
    const [price] = await c.kilo.printLabels([job.id]);
    await c.kilo.setSetting('pos.weighedLayout', '2IIIIIWWWWWWC');
    const job2 = await c.kilo.queueWeighedLabel({
      productId: 'tom',
      lotId: 'tom1',
      netGrams: 1234,
    });
    const [weight] = await c.kilo.printLabels([job2.id]);
    expect(price!.document.ean13!.slice(7, 12)).toBe('00494');
    expect(weight!.document.ean13!.slice(7, 12)).toBe('01234');
  });

  it('a weighed label for a product without price is blocked and bound later; bad input is refused', async () => {
    const c = await setup();
    const job = await c.kilo.queueWeighedLabel({ productId: 'new', lotId: 'new1', netGrams: 800 });
    expect(job.priceSnapshotId).toBe(NO_SNAPSHOT);
    expect((await queue(c)).find((j) => j.id === job.id)).toMatchObject({ status: 'blocked' });
    await c.kilo.setManualPrice('new', 7_000_000);
    const q = await queue(c);
    expect(q.find((j) => j.id === job.id)).toMatchObject({ status: 'ready' });
    // a weighed job keeps its own price; only blocked ones are bound, a shelf redo is queued
    expect(q.filter((j) => j.kind === 'shelf' && j.productId === 'new')).toHaveLength(1);
    expect(
      await code(c.kilo.queueWeighedLabel({ productId: 'pk', lotId: 'pk1', netGrams: 100 })),
    ).toBe('invalid_input');
    expect(
      await code(c.kilo.queueWeighedLabel({ productId: 'tom', lotId: 'new1', netGrams: 100 })),
    ).toBe('invalid_input');
    expect(
      await code(c.kilo.queueWeighedLabel({ productId: 'tom', lotId: 'tom1', netGrams: 0 })),
    ).toBe('invalid_input');
    expect(
      await code(c.kilo.queueWeighedLabel({ productId: 'tom', lotId: 'tom1', netGrams: 10.5 })),
    ).toBe('invalid_input');
    expect(
      await code(c.kilo.queueWeighedLabel({ productId: 'nope', lotId: 'tom1', netGrams: 100 })),
    ).toBe('not_found');
    await c.store.appendMany([
      {
        type: 'product.updated',
        actor: 'seed',
        payload: { productId: 'tom', changes: { itemCode: null } },
      },
    ]);
    expect(
      await code(c.kilo.queueWeighedLabel({ productId: 'tom', lotId: 'tom1', netGrams: 500 })),
    ).toBe('invalid_input');
  });

  it('queues repack labels with count, weight and ingredients', async () => {
    const c = await setup();
    const job = await c.kilo.queueRepackLabels({
      lotId: 'tom1',
      count: 12,
      netGrams: 500,
      ingredients: ' Tomates ',
    });
    expect(job).toMatchObject({
      kind: 'repack',
      copies: 12,
      netGrams: 500,
      ingredients: 'Tomates',
    });
    const [b] = await c.kilo.printLabels([job.id]);
    expect(b).toMatchObject({ copies: 12, kind: 'repack' });
    expect(b!.document).toMatchObject({
      ingredients: 'Tomates',
      netGrams: 500,
      priceToPayMicros: 2_000_000,
    });
    expect(
      await code(
        c.kilo.queueRepackLabels({ lotId: 'tom1', count: 0, netGrams: 500, ingredients: 'x' }),
      ),
    ).toBe('invalid_input');
    expect(
      await code(
        c.kilo.queueRepackLabels({ lotId: 'tom1', count: 2, netGrams: 500, ingredients: '  ' }),
      ),
    ).toBe('invalid_input');
    expect(
      await code(
        c.kilo.queueRepackLabels({ lotId: 'zz', count: 2, netGrams: 500, ingredients: 'x' }),
      ),
    ).toBe('not_found');
  });
});

describe('event guards', () => {
  it('validates the new and extended payloads', () => {
    expect(validateEventPayload('label.bound', { jobId: 'j', snapshotId: 's' })).toBeUndefined();
    expect(validateEventPayload('label.bound', { jobId: 'j' })).toBeDefined();
    expect(validateEventPayload('label.printed', { jobId: 'j' })).toBeUndefined();
    expect(
      validateEventPayload('label.printed', { jobId: 'j', document: { kind: 'shelf' } }),
    ).toBeDefined();
    expect(
      validateEventPayload('label_template.saved', { template: DEFAULT_TEMPLATES.shelf }),
    ).toBeUndefined();
    expect(
      validateEventPayload('label_template.saved', {
        template: { ...DEFAULT_TEMPLATES.shelf, fontScalePermille: 1.5 },
      }),
    ).toBeDefined();
  });
});

describe('bin refill queues the shelf label (review F2)', () => {
  async function lotWithOrigin(c: Ctx, id: string, productId: string, origin: string) {
    await c.store.appendMany([
      {
        type: 'lot.created' as const,
        actor: 'seed',
        payload: {
          lot: {
            id,
            productId,
            supplierProductId: 'sp',
            lotNumber: id,
            internal: false,
            expiry: '2026-04-01',
            expiryKind: 'DDM',
            origin,
            receivedAt: '2026-03-10T08:00:00Z',
            deliveryId: null,
          },
        },
      } as never,
    ]);
  }

  it('queues one ready shelf label with the new lot, its origin and the bin QR', async () => {
    const c = await setup();
    await lotWithOrigin(c, 'tom2', 'tom', 'Italie');
    const bin = await c.kilo.createContainer({ code: 'BIN9' });
    await c.kilo.fillContainer({ containerId: bin.id, lotId: 'tom2', qty: 1000 });
    const jobs = await queue(c);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      kind: 'shelf',
      lotId: 'tom2',
      copies: 1,
      status: 'ready',
      priceSnapshotId: 'snap-tom',
    });
    const [b] = await c.kilo.printLabels([jobs[0]!.id]);
    expect(b!.document).toMatchObject({ origin: 'Italie', binQr: 'kilo:bin:BIN9' });
  });

  it('blocks the label of an unpriced product and binds it on validation', async () => {
    const c = await setup();
    const bin = await c.kilo.createContainer({ code: 'BIN1' });
    await c.kilo.fillContainer({ containerId: bin.id, lotId: 'new1', qty: 1000 });
    const [job] = await queue(c, 'blocked');
    expect(job).toMatchObject({ lotId: 'new1', priceSnapshotId: NO_SNAPSHOT });
    await c.kilo.setManualPrice('new', 6_500_000);
    expect(await queue(c, 'blocked')).toHaveLength(0);
    expect((await queue(c, 'ready')).some((j) => j.id === job!.id)).toBe(true);
  });

  it('adds nothing for a second fill of the same lot before printing', async () => {
    const c = await setup();
    const bin = await c.kilo.createContainer({ code: 'BIN2' });
    await c.kilo.fillContainer({ containerId: bin.id, lotId: 'tom1', qty: 1000 });
    await c.kilo.fillContainer({ containerId: bin.id, lotId: 'tom1', qty: 500 });
    expect(await queue(c)).toHaveLength(1);
  });
});
