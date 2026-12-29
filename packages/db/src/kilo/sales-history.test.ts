// K-PLT-156: imported sales history. FISCAL: imported sales are never Kilo tickets.
import {
  buildSalesRows,
  parseCsv,
  SimulatedSigner,
  fromBase64Url,
  type DraftLine,
  type ImportInput,
  type SalesImportInput,
  type Verifier,
} from '@kilo/core';
import { describe, expect, it } from 'vitest';
import { KiloState } from './state.js';
import { catalogueEvents, makePos } from './test-util.js';

const HEADERS = 'Date;Ticket;Code article;Designation;Quantite;Total TTC;Code barres;PLU';
const sales = (...lines: string[]): SalesImportInput => ({
  source: 'geskopro',
  sales: buildSalesRows(
    parseCsv(new TextEncoder().encode([HEADERS, ...lines].join('\n'))),
    {
      date: 0,
      ticketId: 1,
      externalId: 2,
      name: 3,
      quantity: 4,
      totalTtc: 5,
      gtin: 6,
      itemCode: 7,
    },
    'ventes.csv',
  ),
});

const EAN = '3017620422003';
const simVerifier = async (jwk: Record<string, unknown>): Promise<Verifier> =>
  new SimulatedSigner(new TextDecoder().decode(fromBase64Url(String(jwk.x)) ?? new Uint8Array()));

async function register(deviceId = 'D', now = '2026-03-10T09:00:00.000Z') {
  const signer = new SimulatedSigner('r1');
  const p = makePos({ deviceId, start: now, signer, auditVerifier: simVerifier });
  return p;
}

async function seeded(deviceId = 'D') {
  const p = await register(deviceId);
  // what a catalogue import leaves behind: the former till's ids
  const refs = ['pk', 'riz'].map((id) => ({
    type: 'external_ref.linked' as const,
    actor: 'seed',
    payload: { entity: 'product' as const, entityId: id, externalRef: { source: 'geskopro', id } },
  }));
  await p.store.appendMany(
    catalogueEvents({
      products: [
        { id: 'pk', kind: 'packaged', unit: 'piece', vatBps: 550, name: 'Lentilles' },
        { id: 'riz', kind: 'bulk', unit: 'kg', vatBps: 550, name: 'Riz' },
      ],
      lots: [
        {
          id: 'pk1',
          productId: 'pk',
          expiry: '2026-04-01',
          receivedAt: '2026-03-01T08:00:00Z',
          qty: 3000,
        },
        {
          id: 'pk2',
          productId: 'pk',
          expiry: '2027-06-01',
          receivedAt: '2026-03-02T08:00:00Z',
          qty: 50_000,
        },
        {
          id: 'riz1',
          productId: 'riz',
          expiry: '2027-09-01',
          receivedAt: '2026-03-01T08:00:00Z',
          qty: 50_000,
        },
      ],
      prices: [
        { id: 's-pk', productId: 'pk', unitPriceMicros: 2_500_000, from: '2026-03-01T00:00:00Z' },
        { id: 's-riz', productId: 'riz', unitPriceMicros: 4_000_000, from: '2026-03-01T00:00:00Z' },
      ],
    }).concat(refs),
  );
  return p;
}

type Reg = Awaited<ReturnType<typeof seeded>>;

const run = async (p: Reg, input: SalesImportInput, includeKiloDays?: string[]) => {
  const plan = await p.kilo.planSalesImport(input, includeKiloDays ? { includeKiloDays } : {});
  return { plan, res: await p.kilo.applySalesImport(plan) };
};
const imported = async (p: Reg) =>
  (await p.store.all()).filter((e) => e.type === 'sales_history.imported');

const HISTORY = [
  '05/03/2024;1;pk;Lentilles;4;10,00',
  '05/03/2024;2;Z9;Article parti;1;3,00',
  '06/03/2024;3;riz;Riz;1,500;6,00',
  '01/04/2024;4;pk;Lentilles;2;5,00',
  // days on which the register also sells (see `trade`)
  '10/03/2026;5;pk;Lentilles;7;17,50',
  '31/02/2024;6;pk;Lentilles;1;2,50',
];

describe('dry run and idempotence', () => {
  it('reports period, months, unmatched, rejected and writes nothing', async () => {
    const p = await seeded();
    await p.kilo.closures(); // the register key is written by the first command
    const before = await p.store.all();
    const plan = await p.kilo.planSalesImport(sales(...HISTORY));
    expect(await p.store.all()).toEqual(before);
    expect(plan.period).toEqual({ from: '2024-03-05', to: '2026-03-10' });
    expect(plan.counts.future_day).toBe(0);
    expect(plan.counts.new).toBe(4);
    expect(plan.totalTtcMicros).toBe(41_500_000);
    expect(plan.months.map((m) => [m.month, m.fileTotalTtcMicros, m.days])).toEqual([
      ['2024-03', 19_000_000, 2],
      ['2024-04', 5_000_000, 1],
      ['2026-03', 17_500_000, 1],
    ]);
    expect(plan.unmatched.map((u) => u.label)).toEqual(['Article parti']);
    expect(plan.rejected).toHaveLength(1);
    expect(plan.rejectedTotalTtcMicros).toBe(2_500_000);
    await expect(p.kilo.planSalesImport(sales('01/01/2030;1;pk;L;1;1'))).resolves.toMatchObject({
      counts: { future_day: 1 },
    });
  });

  it('writes nothing for identical content, a new event when it changes, latest wins', async () => {
    const p = await seeded();
    const first = await run(p, sales(...HISTORY));
    expect(first.res).toMatchObject({ written: 4, unchanged: 0, excluded: 0 });
    const events = (await p.store.all()).length;
    const again = await run(p, sales(...[...HISTORY].reverse()));
    expect(again.res).toMatchObject({ written: 0, unchanged: 4 });
    expect((await p.store.all()).length).toBe(events);
    const changed = await run(p, sales('05/03/2024;1;pk;Lentilles;9;22,50'));
    expect(changed.plan.days[0]!.status).toBe('changed');
    expect(changed.res.written).toBe(1);
    expect(await imported(p)).toHaveLength(5);
    const h = await p.kilo.queries.importedSalesHistory({ from: '2024-03-05', to: '2024-03-05' });
    expect(h.totalTtcMicros).toBe(22_500_000);
  });

  it('gives the same winner on every device, whatever the order and repetitions', async () => {
    const a = await seeded('A');
    await run(a, sales('05/03/2024;1;pk;Lentilles;1;2,50'));
    a.ctl.now = '2026-03-11T09:00:00.000Z';
    await run(a, sales('05/03/2024;1;pk;Lentilles;2;5,00'));
    const events = await a.store.all();
    const forward = KiloState.rebuild(events);
    const backward = KiloState.rebuild([...events].reverse().concat(events));
    expect([...backward.salesHistory]).toEqual([...forward.salesHistory]);

    const b = await register('B');
    await b.store.importRemote([...events].reverse());
    await b.store.importRemote(events);
    expect(await b.kilo.queries.importedSalesHistory()).toEqual(
      await a.kilo.queries.importedSalesHistory(),
    );
    expect((await b.kilo.queries.importedSalesHistory()).totalTtcMicros).toBe(5_000_000);
  });

  it('is manager only', async () => {
    const p = makePos({ role: 'cashier' });
    await expect(p.kilo.planSalesImport(sales())).rejects.toMatchObject({ code: 'forbidden' });
  });
});

describe('days with Kilo sales', () => {
  const unit = (q: number): DraftLine => ({ kind: 'unit', productId: 'pk', quantityMilli: q });
  const sell = (p: Reg) =>
    p.kilo.completeSale({
      lines: [unit(1000)],
      payments: [{ method: 'cash', amountMicros: 10_000_000 }],
    });

  it('excludes them unless explicitly included', async () => {
    const p = await seeded();
    await sell(p);
    const plain = await run(p, sales(...HISTORY));
    expect(plain.plan.kiloDays).toEqual(['2026-03-10']);
    expect(plain.plan.counts.excluded_kilo).toBe(1);
    expect(plain.res).toMatchObject({ written: 3, excluded: 1 });
    const forced = await run(p, sales(...HISTORY), ['2026-03-10']);
    expect(forced.res).toMatchObject({ written: 1, unchanged: 3 });
    const h = await p.kilo.queries.importedSalesHistory();
    expect(h.supersededDays).toEqual([]);
    expect(h.days).toBe(4);
  });

  it('a Kilo sale arriving after the import hides the imported day: no double count', async () => {
    const p = await seeded();
    await run(p, sales(...HISTORY));
    await sell(p);
    const h = await p.kilo.queries.importedSalesHistory();
    expect(h.supersededDays).toEqual(['2026-03-10']);
    expect(h.totalTtcMicros).toBe(24_000_000);
  });
});

describe('matching', () => {
  it('resolves external reference, GTIN then item code, and never stales a catalogue plan', async () => {
    const p = makePos({});
    const catalogue: ImportInput = {
      source: 'geskopro',
      products: [
        {
          file: 'a.csv',
          line: 2,
          issues: [],
          externalId: 'A1',
          name: 'Biscuits',
          saleUnit: 'piece',
          gtin: EAN,
          itemCode: '12',
        },
      ],
    };
    await p.kilo.applyImport(await p.kilo.planImport(catalogue));
    const cataloguePlan = await p.kilo.planImport({
      source: 'geskopro',
      products: [{ ...catalogue.products![0]!, name: 'Biscuits bio' }],
    });
    const plan = await p.kilo.planSalesImport(
      sales(
        '05/03/2024;1;A1;x;1;1',
        `06/03/2024;1;;y;1;1;${EAN}`,
        '07/03/2024;1;;z;1;1;;12',
        '08/03/2024;1;;Biscuits;1;1',
      ),
    );
    await p.kilo.applySalesImport(plan);
    const id = [...(await p.kilo.state()).products.keys()][0];
    const h = await p.kilo.queries.importedSalesHistory();
    expect(h.products.map((x) => [x.productId, x.quantity])).toEqual([
      [id, 3000],
      [null, 1000],
    ]);
    await expect(p.kilo.applyImport(cataloguePlan)).resolves.toMatchObject({ complete: true });
  });
});

describe('grid', () => {
  const tile = async (p: Reg) => p.kilo.queries.dynamicGrid();

  it('scores imported history, without double count, and keeps the open ticket grid', async () => {
    const p = await seeded();
    const before = await tile(p);
    await p.kilo.recomputeGrid('opening');
    const shown = await p.kilo.queries.currentGrid();
    // open ticket: a draft is not an event; the import must not touch the recorded grid
    const lines = Array.from(
      { length: 20 },
      (_, i) => `${String(i + 10).padStart(2, '0')}/02/2026;1;riz;Riz;9;36`,
    );
    await run(p, sales(...lines));
    expect(await p.kilo.queries.currentGrid()).toEqual(shown);
    expect((await p.store.all()).filter((e) => e.type === 'grid.computed')).toHaveLength(1);

    const score = (g: Awaited<ReturnType<typeof tile>>) =>
      Number(g.tiles.find((t) => t.productId === 'riz')!.score);
    expect(score(await tile(p))).toBeGreaterThan(score(before));
    // the history stays apart from Kilo sales
    expect((await p.kilo.state()).salesByProductDay.size).toBe(0);
  });

  it('counts a day once when Kilo has sales on it', async () => {
    const a = await seeded();
    const b = await seeded();
    const sale = (p: Reg) =>
      p.kilo.completeSale({
        lines: [{ kind: 'unit', productId: 'pk', quantityMilli: 2000 }],
        payments: [{ method: 'cash', amountMicros: 10_000_000 }],
      });
    await sale(a);
    await sale(b);
    await run(a, sales('10/03/2026;1;pk;Lentilles;40;100'));
    a.ctl.now = b.ctl.now = '2026-03-11T09:00:00.000Z';
    const both = await a.kilo.queries.dynamicGrid();
    expect(both.tiles).toEqual((await b.kilo.queries.dynamicGrid()).tiles);
  });
});

/** Sales, a refund, the X, a Z and the month closure of March on a register. */
async function trade(p: Reg) {
  const pay = [{ method: 'cash' as const, amountMicros: 100_000_000 }];
  p.ctl.now = '2026-03-10T09:00:00.000Z';
  const first = await p.kilo.completeSale({
    lines: [
      { kind: 'unit', productId: 'pk', quantityMilli: 5000 },
      { kind: 'weight', productId: 'riz', grossGrams: 750, tareGrams: 0, weightSource: 'scale' },
    ],
    payments: pay,
  });
  await p.kilo.completeSale({
    lines: [{ kind: 'unit', productId: 'pk', quantityMilli: 1000 }],
    payments: pay,
  });
  await p.kilo.refund(
    first.sale.id,
    [{ saleLineId: first.sale.lines[0]!.id, quantity: 1000 }],
    'cash',
  );
  const x = await p.kilo.queries.zPreview('2026-03-10');
  p.ctl.now = '2026-03-10T19:00:00.000Z';
  await p.kilo.closeDay(0, 0);
  p.ctl.now = '2026-04-02T09:00:00.000Z';
  await p.kilo.closeMonth('2026-03');
  return x;
}

/** Every output of the register that the history must not move. */
async function outputs(p: Reg, x: unknown) {
  const s = await p.kilo.state();
  return {
    x,
    tickets: await p.kilo.queries.salesOfDay('2026-03-10'),
    closures: await p.kilo.closures(),
    netByDevice: [...s.netByDevice],
    grandByDevice: [...s.grandByDevice],
    ticketCounter: [...s.ticketCounter],
    lastTicketSignature: [...s.lastTicketSignature],
    lastClosureSignature: [...s.lastClosureSignature],
    refunds: [...s.refundsBySale],
    stockByLot: [...s.stockByLot],
    stockByProduct: [...s.stockByProduct],
    lotIndex: [...s.lotIndex].map(([k, v]) => [k, v.map((e) => ({ ...e, pos: undefined }))]),
  };
}

const HISTORY_WITH_KILO_DAY = [...HISTORY, '02/03/2026;9;pk;Lentilles;500;1250'];

describe('FISCAL: exclusions', () => {
  it('history synced from the back office leaves the register byte-identical', async () => {
    const plain = await seeded();
    const withHistory = await seeded();
    const office = makePos({ deviceId: 'B', start: '2026-03-10T09:00:00.000Z' });
    await office.store.importRemote(await withHistory.store.all());
    await run(office, sales(...HISTORY_WITH_KILO_DAY), ['2026-03-10']);
    const received = await withHistory.store.importRemote(await office.store.all());
    expect(received.rejected).toEqual([]);
    expect(received.imported).toBe(5);

    const a = await outputs(plain, await trade(plain));
    const b = await outputs(withHistory, await trade(withHistory));
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    // the register's own chain, event for event, hashes, Z and month signatures included
    const own = async (p: Reg) =>
      JSON.stringify((await p.store.all()).filter((e) => e.deviceId === 'D'));
    expect(await own(withHistory)).toBe(await own(plain));
    for (const p of [plain, withHistory]) {
      const audit = await p.kilo.auditChain();
      expect(audit.items).toEqual([]);
    }
  });

  it('history imported on the register changes only what commits to the whole log', async () => {
    const plain = await seeded();
    const withHistory = await seeded();
    // an import of nothing writes nothing; it takes the same import id from the test generator
    await run(plain, sales());
    await run(withHistory, sales(...HISTORY_WITH_KILO_DAY), ['2026-03-10']);
    const a = await outputs(plain, await trade(plain));
    const b = await outputs(withHistory, await trade(withHistory));
    // A Z and a month closure record the head hash of the log, which holds the import events:
    // their signature covers it. The test store also stamps one tick per event. Nothing else
    // may differ.
    const strip = (o: typeof a) =>
      JSON.stringify({
        ...o,
        closures: o.closures.map((c) => ({ ...c, signature: null })),
        lastClosureSignature: o.lastClosureSignature.map(([k]) => k),
      }).replace(/2026-01-01T00:00:00\.\d{3}Z/g, 'stamp');
    expect(strip(b)).toBe(strip(a));
    expect((await withHistory.kilo.auditChain()).items).toEqual([]);
    expect(await withHistory.store.verify()).toEqual({ ok: true });
  });

  it('backup and restore keep the history; the cached projection too', async () => {
    const p = await seeded();
    await run(p, sales(...HISTORY));
    const restored = await register('R');
    const backup = JSON.parse(JSON.stringify(await p.store.all())) as Awaited<
      ReturnType<typeof p.store.all>
    >;
    expect((await restored.store.importRemote(backup)).rejected).toEqual([]);
    const want = await p.kilo.queries.importedSalesHistory();
    expect(await restored.kilo.queries.importedSalesHistory()).toEqual(want);
    const state = await p.kilo.state();
    const warm = KiloState.fromSnapshot(structuredClone(state.toSnapshot()));
    expect(warm?.salesHistory).toEqual(state.salesHistory);
    expect(warm?.kiloSaleDays).toEqual(state.kiloSaleDays);
  });
});

describe('allergens of an existing product', () => {
  it('records a list or « aucun allergène » and empties the list of products to complete', async () => {
    const p = makePos({});
    await p.kilo.applyImport(
      await p.kilo.planImport({
        source: 'geskopro',
        products: ['Noix', 'Sel'].map((name, i) => ({
          file: 'a.csv',
          line: i + 2,
          issues: [],
          name,
          saleUnit: 'kg' as const,
        })),
      }),
    );
    const todo = await p.kilo.queries.productsWithoutAllergens();
    expect(todo.map((x) => x.name)).toEqual(['Noix', 'Sel']);
    const [noix, sel] = todo;
    await expect(p.kilo.saveProductAllergens(noix!.id, { allergens: [] })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await p.kilo.saveProductAllergens(noix!.id, { allergens: ['Fruits à coque'] });
    const done = await p.kilo.saveProductAllergens(sel!.id, { none: true });
    expect(done.allergens).toEqual([]);
    expect(done.allergensUnknown).toBeFalsy();
    expect(await p.kilo.queries.productsWithoutAllergens()).toEqual([]);
    const events = (await p.store.all()).length;
    await p.kilo.saveProductAllergens(sel!.id, { none: true });
    expect((await p.store.all()).length).toBe(events);
  });
});

describe('volume', () => {
  // Full measurement (3 years, 270,000 rows) was run once; see the K-PLT-156 report.
  it('a month of 300 products a day: one bounded event a day, stable replay', async () => {
    const p = await seeded();
    const lines: string[] = [];
    for (let d = 1; d <= 30; d++)
      for (let i = 0; i < 300; i++)
        lines.push(`${String(d).padStart(2, '0')}/06/2025;;A${i};Article ${i};1,250;3,35`);
    const { res } = await run(p, sales(...lines));
    expect(res.written).toBe(30);
    const events = await imported(p);
    // under 200 bytes a row: a push of 2 MiB and the server's 5 MiB body limit both hold
    for (const e of events) expect(JSON.stringify(e).length).toBeLessThan(300 * 200);
    const h = await p.kilo.queries.importedSalesHistory();
    expect(h.totalTtcMicros).toBe(9000 * 3_350_000);
    expect(KiloState.rebuild(await p.store.all()).salesHistory.size).toBe(30);
  }, 30_000);
});
