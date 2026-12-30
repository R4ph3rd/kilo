// K-PLT-154: catalogue, sales history and phone receipts through the server. Runs on memory, and on
// PostgreSQL when KILO_TEST_DATABASE_URL is set.
import { expect, it } from 'vitest';
import {
  buildProductRows,
  buildSalesRows,
  buildStockRows,
  parseCsv,
  WebCryptoSigner,
  type EventDraft,
  type ImportInput,
  type KiloEvent,
  type SalesImportInput,
  type UserRole,
} from '@kilo/core';
import {
  createKilo,
  InProcessTransport,
  KiloState,
  MemoryEventStore,
  PULL_CURSOR_KEY,
  SyncEngine,
  type ImportResult,
  type PullResult,
  type PushResult,
  type SyncTransport,
} from '../../../packages/db/src/index';
import { catalogueEvents } from '../../../packages/db/src/kilo/test-util';
import { buildApp, type AppOptions } from './app';
import { snapshotPostgres } from './backup';
import { parseBackup, restoreMemory, serializeBackup, snapshotMemory } from './backup-format';
import { auditRestored, restorePostgres } from './restore';
import { MemoryServerEventRepository, type ServerEventRepository } from './repository';
import { describeRepos, newPostgresRepository, newRepo } from './test-support';
import { verifyArchive } from './verify-archive';

const STORE = 'S';
const ADMIN = { authorization: 'Bearer adm' };
const PAGE_BYTES = 16_000;

const bytes = (v: unknown) => Buffer.byteLength(JSON.stringify(v));

/** Records batch sizes and can lose the network at a given call. */
class Net implements SyncTransport {
  pushes: { events: number; bytes: number }[] = [];
  pulls: { events: number; bytes: number }[] = [];
  /** Call numbers (from 1) that fail: a push after the server stored it, a pull before. */
  cutPush = new Set<number>();
  cutPull = new Set<number>();
  private pushCalls = 0;
  private pullCalls = 0;
  constructor(private readonly inner: SyncTransport) {}
  async push(s: string, d: string, events: KiloEvent[]): Promise<PushResult> {
    const res = await this.inner.push(s, d, events);
    if (this.cutPush.has(++this.pushCalls)) throw new Error('connection cut, answer lost');
    this.pushes.push({ events: events.length, bytes: bytes(events) });
    return res;
  }
  async pull(s: string, after: number, limit: number): Promise<PullResult> {
    if (this.cutPull.has(++this.pullCalls)) throw new Error('connection cut');
    const res = await this.inner.pull(s, after, limit);
    this.pulls.push({ events: res.events.length, bytes: bytes(res.events) });
    return res;
  }
}

async function server(options: Partial<AppOptions> = {}) {
  const repo = await newRepo();
  return { repo, app: buildApp({ repository: repo, adminToken: 'adm', ...options }) };
}
type App = ReturnType<typeof buildApp>;

async function claim(app: App, code: string) {
  const res = await app.inject({ method: 'POST', url: '/pair', payload: { code } });
  expect(res.statusCode).toBe(200);
  return res.json() as { token: string; deviceId: string; role: string };
}

async function pairTill(app: App, deviceId: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/admin/pairing-codes',
    headers: ADMIN,
    payload: { storeId: STORE, deviceId },
  });
  return claim(app, (res.json() as { code: string }).code);
}

/** A phone set up from the till's QR code: role `mobile`, user role `receiver`. */
async function pairPhone(app: App, tillToken: string) {
  const res = await app.inject({
    method: 'POST',
    url: `/v1/stores/${STORE}/mobile-pairing-codes`,
    headers: { authorization: `Bearer ${tillToken}` },
  });
  expect(res.statusCode).toBe(200);
  return claim(app, (res.json() as { code: string }).code);
}

function register(
  app: App,
  paired: { token: string; deviceId: string },
  role: UserRole = 'manager',
  signer?: WebCryptoSigner,
) {
  const ctl = { now: '2026-03-10T09:00:00.000Z' };
  let t = 0;
  const { deviceId, token } = paired;
  const store = new MemoryEventStore({
    storeId: STORE,
    deviceId,
    now: () => new Date(Date.parse(ctl.now) + t++).toISOString(),
  });
  const net = new Net(new InProcessTransport(app, token));
  const engine = new SyncEngine({
    store,
    transport: net,
    storeId: STORE,
    deviceId,
    intervalMs: 1000,
    batchSize: 50,
    maxBatchBytes: PAGE_BYTES,
  });
  const kilo = createKilo({
    store,
    clock: () => ctl.now,
    actor: 'u1',
    role,
    deviceId,
    ...(signer ? { signer } : {}),
  });
  return { store, net, engine, kilo, ctl, deviceId, token };
}
type Register = ReturnType<typeof register>;

/** Syncs through cuts until the device has nothing left to send or receive. */
async function drain(r: Register) {
  let cuts = 0;
  for (let i = 0; i < 20; i++) {
    const s = await r.engine.syncNow();
    if (s.state === 'synced') {
      expect(s.pending).toBe(0);
      return cuts;
    }
    cuts++;
  }
  throw new Error('sync did not converge');
}

/** The whole projection, without `pos` (the event's position in this device's own log). */
const projection = async (r: Register): Promise<unknown> =>
  JSON.parse(
    JSON.stringify(KiloState.rebuild(await r.store.all()).toJSON(), (k, v: unknown) =>
      k === 'pos' ? undefined : v,
    ),
  );

async function push(app: App, r: { deviceId: string; token: string }, events: KiloEvent[]) {
  return app.inject({
    method: 'POST',
    url: `/v1/stores/${STORE}/events`,
    headers: { authorization: `Bearer ${r.token}` },
    payload: { deviceId: r.deviceId, events },
  });
}

/* ---- import files ---- */

const csv = (lines: string[]) => parseCsv(new TextEncoder().encode(lines.join('\n')));

function ean(n: number): string {
  const d = `300${String(n).padStart(9, '0')}`;
  const sum = [...d].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
  return d + ((10 - (sum % 10)) % 10);
}

/** `size` products; packaged ones with an even index get a lot, one in ten of them does not. */
function catalogueFiles(size: number): ImportInput {
  const lines = ['Code;Designation;Unite;TVA;Code barres;Prix TTC;Fournisseur;PA HT;Stock;Lot;DLC'];
  for (let i = 0; i < size; i++) {
    const packaged = i % 2 === 0;
    const lot = packaged && i % 10 !== 0 ? `L${i};01/01/2027` : ';';
    lines.push(
      `A${i};Produit ${i};${packaged ? 'piece' : 'kg'};5,5;${ean(i)};2,50;F${i % 3};1,00;5;${lot}`,
    );
  }
  const file = csv(lines);
  return {
    source: 'geskopro',
    products: buildProductRows(
      file,
      {
        externalId: 0,
        name: 1,
        unit: 2,
        vatRate: 3,
        gtin: 4,
        sellingPriceTtc: 5,
        supplierName: 6,
        purchasePriceHt: 7,
      },
      'articles.csv',
    ),
    stock: buildStockRows(
      file,
      { externalId: 0, quantity: 8, lotNumber: 9, expiry: 10 },
      'articles.csv',
    ),
  };
}

function salesFiles(days: number, perDay: number): SalesImportInput {
  const lines = ['Date;Code article;Designation;Quantite;Total TTC'];
  for (let d = 0; d < days; d++) {
    const day = new Date(Date.UTC(2024, 0, 2 + d)).toISOString().slice(0, 10);
    for (let i = 0; i < perDay; i++) {
      const p = i * 2; // packaged products
      lines.push(`${day.split('-').reverse().join('/')};A${p};Produit ${p};${1 + (d % 3)};2,50`);
    }
  }
  return {
    source: 'geskopro',
    sales: buildSalesRows(
      csv(lines),
      { date: 0, externalId: 1, name: 2, quantity: 3, totalTtc: 4 },
      'ventes.csv',
    ),
  };
}

async function importAll(r: Register, catalogue: ImportInput, sales: SalesImportInput) {
  expect((await r.kilo.applyImport(await r.kilo.planImport(catalogue))).complete).toBe(true);
  const plan = await r.kilo.planSalesImport(sales);
  expect((await r.kilo.applySalesImport(plan)).written).toBe(plan.counts.new);
}

describeRepos('import through the server', () => {
  it('sends an import to a second device in bounded batches, resuming after cuts', async () => {
    const { app, repo } = await server({ maxPullBytes: PAGE_BYTES });
    const till = register(app, await pairTill(app, 'A'));
    const other = register(app, await pairTill(app, 'B'));
    await importAll(till, catalogueFiles(40), salesFiles(30, 15));

    till.net.cutPush = new Set([3, 4]);
    expect(await drain(till)).toBe(2);
    other.net.cutPull = new Set([2, 5]);
    expect(await drain(other)).toBe(2);

    const sent = await till.store.all();
    expect(await repo.head(STORE)).toBe(sent.length);
    expect((await other.store.all()).map((e) => e.id)).toEqual(sent.map((e) => e.id));
    expect(await projection(other)).toEqual(await projection(till));
    const state = await other.kilo.state();
    expect([state.products.size, state.salesHistory.size]).toEqual([40, 30]);
    for (const batches of [till.net.pushes, other.net.pulls]) {
      expect(batches.length).toBeGreaterThan(5);
      // the wire adds the array brackets to the events counted against the cap
      expect(batches.every((b) => b.events === 1 || b.bytes <= PAGE_BYTES + 2)).toBe(true);
    }
  }, 60_000);
});

/* ---- phone receipts and roles ---- */

/** A store whose till has one supplier and one product already on sale. */
async function storeWithTill() {
  const { app, repo } = await server();
  const till = register(app, await pairTill(app, 'T'), 'manager', await WebCryptoSigner.generate());
  await till.store.appendMany(
    catalogueEvents({
      products: [{ id: 'pk', kind: 'packaged', unit: 'piece', vatBps: 550, name: 'Lentilles' }],
      lots: [],
      prices: [{ id: 's-pk', productId: 'pk', unitPriceMicros: 2_500_000, from: '2026-01-01Z' }],
    }),
  );
  const supplier = await till.kilo.createSupplier({ name: 'Terres' });
  const reference = await till.kilo.createSupplierProduct({
    supplierId: supplier.id,
    productId: 'pk',
    purchasePriceHtMicros: 1_000_000,
    packSizeUnits: 6_000,
  });
  await drain(till);
  const phone = register(app, await pairPhone(app, till.token), 'receiver');
  await drain(phone);
  return { app, repo, till, phone, supplier, reference };
}

const newProduct = (name: string) => ({
  name,
  category: 'Épicerie',
  kind: 'packaged' as const,
  saleUnit: 'piece' as const,
  vatBps: 550,
  allergens: [],
});
const parcel = { packCount: 1, priceMicros: 1_000_000, expiry: '2027-01-01', expiryKind: 'DDM' };

describeRepos('a receipt made on a paired phone', () => {
  it('reaches the till with its new sheet, alias and stock, and the till knows the code', async () => {
    const { till, phone, supplier, reference } = await storeWithTill();
    const created = await phone.kilo.createFromScan({
      raw: ean(500),
      supplierId: supplier.id,
      product: newProduct('Pois chiches'),
      reference: { purchasePriceHtMicros: 1_000_000, packSizeUnits: 6_000 },
    });
    await phone.kilo.linkCode({
      raw: 'FOURNISSEUR-QR-7',
      supplierId: supplier.id,
      productId: 'pk',
      supplierProductId: reference.id,
    });
    const delivery = await phone.kilo.openDelivery({
      supplierId: supplier.id,
      number: 'BL-9',
      date: '2026-03-10',
    });
    await phone.kilo.addLine(delivery.id, {
      ...parcel,
      expiryKind: 'DDM',
      supplierProductId: created.supplierProduct.id,
      lotNumber: 'N1',
    });
    await phone.kilo.addLine(delivery.id, {
      ...parcel,
      expiryKind: 'DDM',
      supplierProductId: reference.id,
      lotNumber: 'N2',
    });
    expect((await phone.kilo.validateDelivery(delivery.id)).ok).toBe(true);
    await drain(phone);
    await drain(till);

    const state = await till.kilo.state();
    expect(state.products.get(created.product.id)?.name).toBe('Pois chiches');
    expect(state.stockByProduct.get(created.product.id)).toBe(6_000);
    expect(state.stockByProduct.get('pk')).toBe(6_000);
    const next = await till.kilo.openDelivery({
      supplierId: supplier.id,
      number: 'BL-10',
      date: '2026-03-11',
    });
    for (const [raw, productId] of [
      [ean(500), created.product.id],
      ['FOURNISSEUR-QR-7', 'pk'],
    ] as const) {
      const scan = await till.kilo.scan(next.id, raw);
      expect([scan.match.step, scan.proposal?.productId]).toEqual(['alias', productId]);
    }
  });

  it('refuses every import on the phone, and on the server from a mobile token', async () => {
    const { app, repo, phone, till } = await storeWithTill();
    const catalogue = catalogueFiles(4);
    const sales = salesFiles(2, 1);
    const forbidden = { code: 'forbidden' };
    const before = await phone.store.all();
    await expect(phone.kilo.planImport(catalogue)).rejects.toMatchObject(forbidden);
    await expect(phone.kilo.planSalesImport(sales)).rejects.toMatchObject(forbidden);
    await expect(
      phone.kilo.applyImport(await till.kilo.planImport(catalogue)),
    ).rejects.toMatchObject(forbidden);
    await expect(
      phone.kilo.applySalesImport(await till.kilo.planSalesImport(sales)),
    ).rejects.toMatchObject(forbidden);
    await expect(
      phone.kilo.recordOpeningStock({
        productId: 'pk',
        source: 'geskopro',
        lots: [{ quantity: 1000, lotNumber: 'L', expiry: '2027-01-01' }],
      }),
    ).rejects.toMatchObject(forbidden);
    expect(await phone.store.all()).toEqual(before);

    // A tampered app holding a mobile token: each kind of import event is refused by itself.
    const head = await repo.head(STORE);
    const rogue = register(app, phone, 'manager');
    await rogue.store.importRemote(await till.store.all());
    await importAll(rogue, catalogue, sales);
    const written = await rogue.store.ownAfter(0);
    const kinds = new Map(written.map((e) => [e.type, e]));
    const stock = written.find((e) => e.type === 'stock.moved' && e.payload.reason === 'opening');
    for (const type of [
      'sales_history.imported',
      'stock.opening_pending',
      'supplier.created',
      'product.created',
    ] as const) {
      expect((await push(app, phone, [kinds.get(type)!])).statusCode, type).toBe(403);
    }
    expect((await push(app, phone, [stock!])).statusCode).toBe(403);
    expect(await repo.head(STORE)).toBe(head);

    // Closing a warning: the phone may for a delivery, not for opening stock (part of the import).
    const settle = (issueId: string) => ({
      type: 'issue.settled' as const,
      actor: 'u',
      payload: { issueId, note: 'vu' },
    });
    const [opening] = await rogue.store.appendMany([settle('opening:x:y')]);
    expect((await push(app, phone, [opening!])).statusCode).toBe(403);
    expect(await repo.head(STORE)).toBe(head);
    await phone.store.appendMany([settle('delivery:line_not_stocked:d:l')]);
    await drain(phone);
    expect(await repo.head(STORE)).toBeGreaterThan(head);
  });
});

/* ---- the new event types in the archive, the audit and the backup (FISCAL) ---- */

async function backupAndRestore(source: ServerEventRepository) {
  const memory = source instanceof MemoryServerEventRepository;
  const snapshot = memory
    ? await snapshotMemory(source)
    : await snapshotPostgres((source as Awaited<ReturnType<typeof newPostgresRepository>>).rawPool);
  const parsed = parseBackup(serializeBackup(snapshot)).snapshot;
  if (memory) {
    const target = new MemoryServerEventRepository();
    await restoreMemory(target, parsed);
    return { target, parsed };
  }
  const target = await newPostgresRepository();
  await restorePostgres(target.rawPool, parsed);
  return { target, parsed };
}

/** A line arriving after the validation raises a warning, which a person then closes. */
async function settledWarning(
  till: ReturnType<typeof register>,
  supplierId: string,
  supplierProductId: string,
) {
  const checked = await till.kilo.openDelivery({
    supplierId,
    number: 'BL-2',
    date: '2026-03-10',
  });
  const stocked = await till.kilo.addLine(checked.id, {
    ...parcel,
    expiryKind: 'DDM',
    supplierProductId,
    lotNumber: 'Y',
  });
  expect((await till.kilo.validateDelivery(checked.id)).ok).toBe(true);
  await till.store.appendMany([
    {
      type: 'delivery.line_added',
      actor: 'u',
      payload: { line: { ...stocked, id: 'late-line', lotNumber: 'Z' } },
    },
  ]);
  const [alert] = await till.kilo.queries.deliveryIssues(checked.id);
  await till.kilo.closeIssue({ issueId: alert!.issueId, note: 'recu a part' });
}

const NEW_EVENTS: [string, (e: KiloEvent) => boolean][] = [
  ['code_alias.reassigned', (e) => e.type === 'code_alias.reassigned'],
  ['delivery.line_cancelled', (e) => e.type === 'delivery.line_cancelled'],
  ['issue.settled', (e) => e.type === 'issue.settled'],
  ['external_ref.linked', (e) => e.type === 'external_ref.linked'],
  ['stock.opening_pending', (e) => e.type === 'stock.opening_pending'],
  ['opening stock', (e) => e.type === 'stock.moved' && e.payload.reason === 'opening'],
  ['sales_history.imported', (e) => e.type === 'sales_history.imported'],
];

describeRepos('new events in archive, audit and backup', () => {
  it('archives the month of the import, audits clean and restores', async () => {
    const { app, repo, till, supplier, reference } = await storeWithTill();
    // an existing product found again by barcode gets the former system's id
    await till.kilo.createFromScan({
      raw: ean(1),
      supplierId: supplier.id,
      product: { ...newProduct('Produit 1'), saleUnit: 'kg', kind: 'bulk' },
      reference: { purchasePriceHtMicros: 1_000_000 },
    });
    await importAll(till, catalogueFiles(12), salesFiles(3, 4));
    await till.kilo.linkCode({
      raw: 'QR-FAUX',
      supplierId: supplier.id,
      productId: 'pk',
      supplierProductId: reference.id,
    });
    const other = await till.kilo.createFromScan({
      raw: ean(600),
      supplierId: supplier.id,
      product: newProduct('Autre'),
      reference: { purchasePriceHtMicros: 1_000_000 },
    });
    await till.kilo.reassignCode({
      raw: 'QR-FAUX',
      supplierId: supplier.id,
      productId: other.product.id,
      supplierProductId: other.supplierProduct.id,
    });
    const delivery = await till.kilo.openDelivery({
      supplierId: supplier.id,
      number: 'BL-1',
      date: '2026-03-10',
    });
    const line = await till.kilo.addLine(delivery.id, {
      ...parcel,
      expiryKind: 'DDM',
      supplierProductId: reference.id,
      lotNumber: 'X',
    });
    await till.kilo.removeLine({ deliveryId: delivery.id, lineId: line.id });
    await settledWarning(till, supplier.id, reference.id);
    const lot: EventDraft[] = catalogueEvents({
      products: [],
      lots: [
        { id: 'l1', productId: 'pk', expiry: '2027-01-01', receivedAt: '2026-03-01Z', qty: 9000 },
      ],
    });
    await till.store.appendMany(lot);
    await till.kilo.completeSale({
      lines: [{ kind: 'unit', productId: 'pk', quantityMilli: 1000 }],
      payments: [{ method: 'cash', amountMicros: 2_500_000 }],
    });
    await till.kilo.closeDay(0, 0);
    till.ctl.now = '2026-04-02T06:00:00.000Z';
    await till.kilo.closeMonth('2026-03');
    await drain(till);

    const events = await till.store.all();
    for (const [name, is] of NEW_EVENTS) expect(events.some(is), name).toBe(true);
    const auth = { authorization: `Bearer ${till.token}` };
    const get = (url: string) => app.inject({ method: 'GET', url, headers: auth });
    expect((await get(`/v1/stores/${STORE}/audit`)).json()).toMatchObject({ ok: true });
    const archive = await get(`/v1/stores/${STORE}/archives/2026-03/T`);
    expect(archive.statusCode).toBe(200);
    const key = (await get('/v1/server-key')).json() as { publicKeyJwk: JsonWebKey };
    expect(await verifyArchive(archive.body, { trustedPublicKey: key.publicKeyJwk })).toMatchObject(
      { ok: true, errors: [], keyTrusted: true },
    );
    const archived = archive.body.split('\n');
    expect(archived.some((l) => l.includes('"sales_history.imported"'))).toBe(true);

    const { target, parsed } = await backupAndRestore(repo);
    expect(await auditRestored(target, parsed)).toMatchObject([{ ok: true, problems: [] }]);
    expect((await target.page(STORE, 0, 10_000)).items).toEqual(
      (await repo.page(STORE, 0, 10_000)).items,
    );
  }, 60_000);
});

/* ---- a line removed on the phone while the till validates ---- */

describeRepos('a line removed on the phone while the till validates the delivery', () => {
  it.each(['phone', 'till'] as const)(
    'keeps the lots in the register and the recall, matching stock (%s syncs first)',
    async (first) => {
      const { till, phone, supplier, reference } = await storeWithTill();
      const delivery = await till.kilo.openDelivery({
        supplierId: supplier.id,
        number: 'BL-5',
        date: '2026-03-10',
      });
      const line = await till.kilo.addLine(delivery.id, {
        ...parcel,
        expiryKind: 'DDM',
        supplierProductId: reference.id,
        lotNumber: 'RAPPEL-1',
      });
      await drain(till);
      await drain(phone);

      await phone.kilo.removeLine({ deliveryId: delivery.id, lineId: line.id });
      expect((await till.kilo.validateDelivery(delivery.id)).ok).toBe(true);
      const [a, b] = first === 'phone' ? [phone, till] : [till, phone];
      await drain(a);
      await drain(b);
      await drain(a);
      await till.kilo.completeSale({
        lines: [{ kind: 'unit', productId: 'pk', quantityMilli: 2000 }],
        payments: [{ method: 'cash', amountMicros: 5_000_000 }],
      });
      await drain(till);
      await drain(phone);

      for (const device of [till, phone]) {
        const state = await device.kilo.state();
        expect(state.activeLines(delivery.id)).toEqual([]);
        const rows = await device.kilo.queries.register({ lotNumber: 'RAPPEL-1' });
        expect(rows).toMatchObject([
          { deliveryNoteNumber: 'BL-5', supplierName: 'Terres', quantity: 6_000 },
        ]);
        const trace = (await device.kilo.queries.traceLot(rows[0]!.lotId))!;
        expect([trace.totals.received, trace.totals.sold, trace.remaining]).toEqual([
          6_000, 2_000, 4_000,
        ]);
        expect(trace.sales).toHaveLength(1);
        expect(state.stockByProduct.get('pk')).toBe(4_000);
        expect((await device.kilo.queries.traceSale('pk', '2026-03-10')).lots).toMatchObject([
          { lotNumber: 'RAPPEL-1', supplierName: 'Terres' },
        ]);
      }
      expect(await projection(phone)).toEqual(await projection(till));
    },
  );
});

/* ---- a device updated after the new events were sent (K-PLT-162) ---- */

/**
 * A till on release 0.1.1: it refuses what it does not know, and its pull moves the cursor past
 * the refused events without recording anything. `update()` turns it into the current build.
 */
class OldTill extends MemoryEventStore {
  old = true;
  override async importRemote(events: KiloEvent[]): Promise<ImportResult> {
    if (!this.old) return super.importRemote(events);
    const unknown = events.filter((e) => NEW_EVENTS.some(([, is]) => is(e)));
    const res = await super.importRemote(events.filter((e) => !unknown.includes(e)));
    const refused = unknown.map((e) => ({ id: e.id, reason: 'malformed event: unknown type' }));
    return { ...res, rejected: [...res.rejected, ...refused] };
  }
  async oldPull(transport: SyncTransport) {
    let cursor = Number((await this.getMeta(PULL_CURSOR_KEY)) ?? 0);
    for (;;) {
      const page = await transport.pull(STORE, cursor, 500);
      await this.importRemote(page.events.filter((e) => e.deviceId !== this.deviceId));
      cursor = page.cursor;
      await this.saveMeta(PULL_CURSOR_KEY, String(cursor));
      if (!page.more) return;
    }
  }
}

describeRepos('an old till updated after the import', () => {
  it('fetches what it had refused and matches a till that was up to date', async () => {
    const { app, till, supplier, reference } = await storeWithTill();
    const upToDate = register(app, await pairTill(app, 'U'));
    const paired = await pairTill(app, 'O');
    const store = new OldTill({ storeId: STORE, deviceId: paired.deviceId });
    const net = new Net(new InProcessTransport(app, paired.token));

    // an existing product found again by barcode gets the former system's id
    await till.kilo.createFromScan({
      raw: ean(1),
      supplierId: supplier.id,
      product: { ...newProduct('Produit 1'), saleUnit: 'kg', kind: 'bulk' },
      reference: { purchasePriceHtMicros: 1_000_000 },
    });
    await importAll(till, catalogueFiles(12), salesFiles(3, 4));
    await till.kilo.linkCode({
      raw: 'QR-FAUX',
      supplierId: supplier.id,
      productId: 'pk',
      supplierProductId: reference.id,
    });
    const other = await till.kilo.createFromScan({
      raw: ean(600),
      supplierId: supplier.id,
      product: newProduct('Autre'),
      reference: { purchasePriceHtMicros: 1_000_000 },
    });
    await till.kilo.reassignCode({
      raw: 'QR-FAUX',
      supplierId: supplier.id,
      productId: other.product.id,
      supplierProductId: other.supplierProduct.id,
    });
    const delivery = await till.kilo.openDelivery({
      supplierId: supplier.id,
      number: 'BL-1',
      date: '2026-03-10',
    });
    const line = await till.kilo.addLine(delivery.id, {
      ...parcel,
      expiryKind: 'DDM',
      supplierProductId: reference.id,
      lotNumber: 'X',
    });
    await till.kilo.removeLine({ deliveryId: delivery.id, lineId: line.id });
    await settledWarning(till, supplier.id, reference.id);
    await drain(till);
    const sent = await till.store.all();
    for (const [name, is] of NEW_EVENTS) expect(sent.some(is), name).toBe(true);

    await store.oldPull(net);
    await drain(upToDate);
    const missing = sent.filter((e) => NEW_EVENTS.some(([, is]) => is(e))).length;
    expect((await store.all()).length).toBe(sent.length - missing);
    // the old build's own cursor is at the end: it would never ask again
    expect(Number(await store.getMeta(PULL_CURSOR_KEY))).toBe(sent.length);

    store.old = false;
    const engine = new SyncEngine({
      store,
      transport: net,
      storeId: STORE,
      deviceId: paired.deviceId,
      intervalMs: 1000,
    });
    const status = await engine.syncNow();
    expect(status).toMatchObject({ state: 'synced', received: missing, rejected: 0 });
    expect(status.needsUpdate).toBeUndefined();
    const all = await store.all();
    expect(all.map((e) => e.id).sort()).toEqual(sent.map((e) => e.id).sort());
    const rebuilt = await projection({ ...upToDate, store });
    expect(rebuilt).toEqual(await projection(upToDate));
  }, 60_000);
});
