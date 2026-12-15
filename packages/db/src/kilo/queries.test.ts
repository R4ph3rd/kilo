import { describe, expect, it } from 'vitest';
import { makeKilo, seedCatalogue } from './test-util.js';

async function scenario() {
  const { kilo, store } = makeKilo();
  const c = await seedCatalogue(kilo);
  const other = await kilo.createSupplier({ name: 'Épices; "Rares"' });
  const sp2 = await kilo.createSupplierProduct({
    supplierId: other.id,
    productId: c.packaged.id,
    packSizeUnits: 1000,
    purchasePriceHtMicros: 1,
  });
  const d1 = await kilo.openDelivery({
    supplierId: c.supplier.id,
    number: 'BL-1',
    date: '2026-01-05',
  });
  await kilo.addLine(d1.id, {
    supplierProductId: c.spPackaged.id,
    packCount: 2,
    priceMicros: 1_000_000,
    lotNumber: 'LOT-A',
    expiry: '2026-01-07',
    expiryKind: 'DLC',
    origin: 'FR',
  });
  await kilo.addLine(d1.id, {
    supplierProductId: c.spBulk.id,
    packCount: 1,
    netWeightGrams: 25_000,
    priceMicros: 40_000_000,
    lotNumber: 'RIZ-9',
    expiry: '2027-03-01',
    expiryKind: 'DDM',
  });
  const r1 = await kilo.validateDelivery(d1.id);
  const d2 = await kilo.openDelivery({ supplierId: other.id, number: 'BL-2', date: '2026-02-10' });
  await kilo.addLine(d2.id, {
    supplierProductId: sp2.id,
    packCount: 1,
    priceMicros: 1,
    lotNumber: 'LOT-B',
    expiry: '2026-06-01',
    expiryKind: 'DLC',
  });
  await kilo.validateDelivery(d2.id);
  const lots = (r1.ok ? r1.events : [])
    .filter((e) => e.type === 'lot.created')
    .map((e) => (e.payload as { lot: { id: string } }).lot.id);
  return { kilo, store, c, other, lots, d1 };
}

describe('register CSV injection', () => {
  it('neutralises cells starting with = + - @ tab or CR', async () => {
    const { kilo } = makeKilo();
    const c = await seedCatalogue(kilo);
    const evil = await kilo.createSupplier({ name: '=HYPERLINK("x")' });
    const sp = await kilo.createSupplierProduct({
      supplierId: evil.id,
      productId: c.packaged.id,
      packSizeUnits: 1000,
      purchasePriceHtMicros: 1,
    });
    const d = await kilo.openDelivery({ supplierId: evil.id, number: '+BL', date: '2026-01-05' });
    await kilo.addLine(d.id, {
      supplierProductId: sp.id,
      packCount: 1,
      priceMicros: 1,
      lotNumber: '@LOT\tX',
      expiry: '2026-06-01',
      expiryKind: 'DLC',
      origin: '-FR',
    });
    await kilo.validateDelivery(d.id);
    const csv = await kilo.queries.registerCsv();
    const body = csv.slice(1).split('\r\n').slice(1).filter(Boolean);
    expect(body.length).toBeGreaterThan(0);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain(`'+BL`);
    expect(csv).toContain(`'@LOT\tX`);
    expect(csv).toContain(`'-FR`);
    for (const line of body) {
      for (const cell of line.split(';')) {
        expect(/^[=+\-@\t\r]/.test(cell.replace(/^"/, ''))).toBe(false);
      }
    }
  });
});

describe('queries', () => {
  it('register filters by product, supplier, lot and period', async () => {
    const { kilo, c, other } = await scenario();
    const q = kilo.queries;
    expect(await q.register()).toHaveLength(3);
    expect((await q.register({ productId: c.packaged.id })).map((r) => r.lotNumber)).toEqual([
      'LOT-A',
      'LOT-B',
    ]);
    expect((await q.register({ supplierId: other.id })).map((r) => r.lotNumber)).toEqual(['LOT-B']);
    expect((await q.register({ lotNumber: 'riz' })).map((r) => r.lotNumber)).toEqual(['RIZ-9']);
    expect((await q.register({ from: '2026-02-01' })).map((r) => r.lotNumber)).toEqual(['LOT-B']);
    expect((await q.register({ to: '2026-01-31' })).map((r) => r.lotNumber)).toEqual([
      'LOT-A',
      'RIZ-9',
    ]);
    expect(await q.register({ from: '2026-03-01' })).toEqual([]);
  });

  it('traceLot goes downward: reception, fills, sales, losses, remaining, bins', async () => {
    const { kilo, store, c, lots } = await scenario();
    const rice = lots[1]!;
    const bin = await kilo.createContainer({ code: 'BIN1' });
    await kilo.fillContainer({ containerId: bin.id, lotId: rice, qty: 10_000 });
    await store.append({
      type: 'sale.completed',
      actor: 'u',
      payload: {
        sale: {
          id: 'sale1',
          at: '2026-01-06T09:30:00.000Z',
          totalMicros: 0 as never,
          payments: [],
          lines: [
            {
              id: 'sl1',
              productId: c.bulk.id,
              unit: 'kg',
              quantity: 400 as never,
              unitPriceMicros: 0 as never,
              priceSnapshotId: 's',
              vatBps: 550 as never,
              totalMicros: 0 as never,
              allocations: [{ lotId: rice, quantity: 400 as never }],
            },
          ],
        },
      },
    });
    await store.append({
      type: 'stock.moved',
      actor: 'u',
      payload: {
        lotId: rice,
        productId: c.bulk.id,
        quantity: -400 as never,
        reason: 'sale',
        refId: 'sale1',
      },
    });
    await kilo.recordLoss({ lotId: rice, qty: 100, reason: 'humidité' });
    const t = (await kilo.queries.traceLot(rice))!;
    expect(t.totals).toEqual({ received: 25_000, sold: 400, lost: 100 });
    expect(t.remaining).toBe(24_500);
    expect(t.sales).toEqual([
      { saleId: 'sale1', lineId: 'sl1', at: '2026-01-06T09:30:00.000Z', quantity: 400 },
    ]);
    expect(t.losses[0]).toMatchObject({ quantity: 100, reason: 'humidité' });
    expect(t.fills).toHaveLength(1);
    expect(t.inBins).toEqual([{ containerId: bin.id, code: 'BIN1', quantity: 9_500 }]);
    expect(t.supplierName).toBe('Terres du Sud');
    expect(await kilo.queries.traceLot('unknown')).toBeNull();
  });

  it('traceSale goes upward from a product and a day (Paris)', async () => {
    const { kilo, store, c, lots } = await scenario();
    const mk = (id: string, at: string, lot: string) =>
      store.append({
        type: 'sale.completed',
        actor: 'u',
        payload: {
          sale: {
            id,
            at,
            totalMicros: 0 as never,
            payments: [],
            lines: [
              {
                id: id + 'l',
                productId: c.bulk.id,
                unit: 'kg',
                quantity: 500 as never,
                unitPriceMicros: 0 as never,
                priceSnapshotId: 's',
                vatBps: 550 as never,
                totalMicros: 0 as never,
                allocations: [{ lotId: lot, quantity: 500 as never }],
              },
            ],
          },
        },
      });
    await mk('a', '2026-01-06T10:00:00Z', lots[1]!);
    await mk('b', '2026-01-06T11:00:00Z', lots[1]!);
    await mk('c', '2026-01-06T23:30:00Z', lots[1]!); // 00:30 on the 7th in Paris
    const t = await kilo.queries.traceSale(c.bulk.id, '2026-01-06');
    expect(t.lots).toEqual([
      {
        lotId: lots[1],
        lotNumber: 'RIZ-9',
        supplierId: c.supplier.id,
        supplierName: 'Terres du Sud',
        quantity: 1000,
        lines: 2,
      },
    ]);
    expect((await kilo.queries.traceSale(c.bulk.id, '2026-01-07')).lots[0]?.quantity).toBe(500);
    expect((await kilo.queries.traceSale(c.bulk.id, '2026-01-08')).lots).toEqual([]);
  });

  it('dlcAlerts flags lots within the threshold with stock left', async () => {
    const { kilo, lots } = await scenario();
    expect(
      (await kilo.queries.dlcAlerts('2026-01-05')).map((a) => [a.lotNumber, a.daysLeft]),
    ).toEqual([['LOT-A', 2]]);
    expect(await kilo.queries.dlcAlerts('2026-01-03')).toEqual([]);
    expect((await kilo.queries.dlcAlerts('2026-01-03', 5)).map((a) => a.lotNumber)).toEqual([
      'LOT-A',
    ]);
    expect((await kilo.queries.dlcAlerts('2026-01-09'))[0]).toMatchObject({
      lotNumber: 'LOT-A',
      daysLeft: -2,
    });
    await kilo.recordLoss({ lotId: lots[0]!, qty: 24_000, reason: 'périmé' });
    expect(await kilo.queries.dlcAlerts('2026-01-05')).toEqual([]);
  });

  it('stockByProduct sums lots', async () => {
    const { kilo, c } = await scenario();
    const s = await kilo.queries.stockByProduct();
    expect(s.map((p) => [p.productName, p.quantity])).toEqual([
      ['Lentilles vertes 500 g', 25_000],
      ['Riz basmati vrac', 25_000],
    ]);
    expect(s[0]!.lots).toHaveLength(2);
    expect(s[0]!.productId).toBe(c.packaged.id);
  });

  it('registerCsv snapshot: BOM, ; separator, CRLF, JJ/MM/AAAA, comma decimals, quoting', async () => {
    const { kilo } = await scenario();
    const csv = await kilo.queries.registerCsv();
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1)).toMatchInlineSnapshot(`
      "Date de réception;Fournisseur;N° bon de livraison;Produit;N° de lot;Lot interne;Type de date;Date limite;Origine;Quantité;Unité
      05/01/2026;Terres du Sud;BL-1;Lentilles vertes 500 g;LOT-A;non;DLC;07/01/2026;FR;24,000;pièce
      05/01/2026;Terres du Sud;BL-1;Riz basmati vrac;RIZ-9;non;DDM;01/03/2027;;25,000;kg
      10/02/2026;"Épices; ""Rares""";BL-2;Lentilles vertes 500 g;LOT-B;non;DLC;01/06/2026;FR;1,000;pièce
      "
    `);
    expect(csv.split('\r\n')).toHaveLength(5);
  });
});
