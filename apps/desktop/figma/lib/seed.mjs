// The demonstration store « Épicerie du Marché », written through the app's own commands with a
// clock moved day by day, so every screen shows believable and identical figures.
import { at, kilo } from './app.mjs';

const E = (n) => Math.round(n * 100) * 10_000;

function catalogue(k, arg) {
  return (async () => {
    const ids = {};
    const containers = {};
    const sups = {};
    for (const name of ['Terres du Sud', 'Maison Vrac'])
      sups[name] = (await k.createSupplier({ name })).id;
    const sp = {};
    for (const p of arg.products) {
      const product = await k.createProduct({
        name: p.name,
        category: p.category,
        kind: p.kind,
        saleUnit: p.unit,
        vatBps: 550,
        allergens: p.allergens ?? [],
        defaultOrigin: 'France',
      });
      ids[p.key] = product.id;
      sp[p.key] = (
        await k.createSupplierProduct({
          supplierId: sups[p.supplier ?? 'Terres du Sud'],
          productId: product.id,
          ...(p.gtin ? { gtin: p.gtin } : {}),
          ...(p.unit === 'kg' ? { packSizeGrams: 10_000 } : { packSizeUnits: 12_000 }),
          purchasePriceHtMicros: p.cost,
        })
      ).id;
    }
    let n = 0;
    for (const supplier of Object.keys(sups)) {
      const d = await k.openDelivery({
        supplierId: sups[supplier],
        number: `BL-2026-0${41 + n++}`,
        date: '2026-05-26',
      });
      for (const p of arg.products.filter((x) => (x.supplier ?? 'Terres du Sud') === supplier)) {
        await k.addLine(d.id, {
          supplierProductId: sp[p.key],
          packCount: p.packs ?? 6,
          ...(p.unit === 'kg' ? { netWeightGrams: (p.packs ?? 6) * 10_000 } : {}),
          priceMicros: p.cost,
          lotNumber: p.lot,
          expiry: p.expiry,
          expiryKind: p.unit === 'kg' && p.kind === 'produce' ? 'DLC' : 'DDM',
          origin: 'France',
        });
      }
      const res = await k.validateDelivery(d.id);
      if (!res.ok) throw new Error(`seed delivery: ${JSON.stringify(res.errors)}`);
    }
    for (const p of arg.products) if (p.price) await k.setManualPrice(ids[p.key], p.price);
    for (const p of arg.products) if (p.itemCode) await k.assignItemCode(ids[p.key], p.itemCode);
    const s = await k.state();
    const lots = await k.queries.stockByProduct();
    const lotOf = (key) => lots.find((x) => x.productId === ids[key]).lots[0].lotId;
    for (const [code, key, label, tare, grams] of [
      ['B-01', 'riz', 'Bac riz', 250, 18_000],
      ['B-02', 'amandes', 'Bac amandes', 180, 900],
      ['B-03', 'avoine', 'Bac avoine', 200, 12_000],
    ]) {
      const c = await k.createContainer({ code, label, tareGrams: tare });
      containers[code] = c.id;
      await k.fillContainer({ containerId: c.id, lotId: lotOf(key), qty: grams });
    }
    containers['B-04'] = (
      await k.createContainer({ code: 'B-04', label: 'Bac libre', tareGrams: 200 })
    ).id;
    await k.createContainer({ code: 'J-01', label: 'Bocal client', tareGrams: 420 });
    void s;
    return { ids, containers, sups, sp };
  })();
}

const sellIn = async (k, arg) => {
  const cat = await k.queries.catalogue();
  const price = (id) => cat.find((c) => c.product.id === id).price;
  for (const ticket of arg.tickets) {
    const lines = ticket.lines.map(([key, q]) => {
      const id = arg.ids[key];
      const snap = price(id);
      return cat.find((c) => c.product.id === id).product.saleUnit === 'kg'
        ? { kind: 'weight', productId: id, grossGrams: q, snapshotId: snap.id }
        : { kind: 'unit', productId: id, quantityMilli: q * 1000, snapshotId: snap.id };
    });
    const total = ticket.lines.reduce((a, [key, q]) => {
      const p = price(arg.ids[key]).unitPriceMicros;
      const kg = cat.find((c) => c.product.id === arg.ids[key]).product.saleUnit === 'kg';
      return a + Math.round((kg ? (p * q) / 1000 : p * q) / 10_000) * 10_000;
    }, 0);
    await k.completeSale({
      lines,
      payments: [{ method: ticket.method, amountMicros: total }],
    });
  }
};

const closeIn = async (k, day) => {
  const z = await k.queries.zPreview(day, 50_000_000);
  await k.closeDay(z.cashExpectedMicros, 50_000_000, day);
};

export const PRODUCTS = [
  {
    key: 'pommes',
    name: 'Pommes Gala',
    category: 'Fruits',
    kind: 'produce',
    unit: 'kg',
    cost: E(16),
    price: E(3.2),
    lot: 'PG-2605',
    expiry: '2026-06-28',
    itemCode: '10001',
  },
  {
    key: 'carottes',
    name: 'Carottes',
    category: 'Légumes',
    kind: 'produce',
    unit: 'kg',
    cost: E(9),
    price: E(2.1),
    lot: 'CA-2605',
    expiry: '2026-06-30',
  },
  {
    key: 'bananes',
    name: 'Bananes',
    category: 'Fruits',
    kind: 'produce',
    unit: 'kg',
    cost: E(12),
    price: E(2.4),
    lot: 'BA-2605',
    expiry: '2026-06-14',
    packs: 1,
  },
  {
    key: 'courgettes',
    name: 'Courgettes',
    category: 'Légumes',
    kind: 'produce',
    unit: 'kg',
    cost: E(13),
    price: E(2.6),
    lot: 'CO-2605',
    expiry: '2026-06-25',
    packs: 1,
  },
  {
    key: 'fraises',
    name: 'Barquette de fraises 250 g',
    category: 'Fruits',
    kind: 'packaged',
    unit: 'piece',
    cost: E(20),
    price: E(3.5),
    lot: 'FR-1306',
    expiry: '2026-06-16',
    gtin: '3760000000055',
  },
  {
    key: 'lentilles',
    name: 'Lentilles vertes 500 g',
    category: 'Épicerie',
    kind: 'packaged',
    unit: 'piece',
    cost: E(15),
    price: E(2.5),
    lot: 'LE-2605',
    expiry: '2027-08-18',
    gtin: '3760000000017',
    supplier: 'Maison Vrac',
  },
  {
    key: 'pates',
    name: 'Pâtes torsades 500 g',
    category: 'Épicerie',
    kind: 'packaged',
    unit: 'piece',
    cost: E(11),
    price: E(1.8),
    lot: 'PA-2605',
    expiry: '2027-05-31',
    gtin: '3760000000024',
    supplier: 'Maison Vrac',
  },
  {
    key: 'miel',
    name: 'Miel de fleurs 500 g',
    category: 'Épicerie',
    kind: 'packaged',
    unit: 'piece',
    cost: E(54),
    price: E(8),
    lot: 'MI-2605',
    expiry: '2028-01-31',
    gtin: '3760000000031',
    supplier: 'Maison Vrac',
  },
  {
    key: 'confiture',
    name: 'Confiture artisanale d’abricots du Roussillon au romarin, pot consigné de 350 g',
    category: 'Épicerie',
    kind: 'packaged',
    unit: 'piece',
    cost: E(36),
    price: E(5.9),
    lot: 'CF-2605',
    expiry: '2027-03-31',
    gtin: '3760000000048',
  },
  {
    key: 'riz',
    name: 'Riz complet',
    category: 'Vrac',
    kind: 'bulk',
    unit: 'kg',
    cost: E(21),
    price: E(4.2),
    lot: 'RZ-2605',
    expiry: '2027-02-28',
    itemCode: '10002',
    supplier: 'Maison Vrac',
  },
  {
    key: 'amandes',
    name: 'Amandes décortiquées',
    category: 'Vrac',
    kind: 'bulk',
    unit: 'kg',
    cost: E(84),
    price: E(14.9),
    lot: 'AM-2605',
    expiry: '2026-12-31',
    supplier: 'Maison Vrac',
    allergens: ['Fruits à coque'],
  },
  {
    key: 'avoine',
    name: 'Flocons d’avoine',
    category: 'Vrac',
    kind: 'bulk',
    unit: 'kg',
    cost: E(14),
    price: E(3.1),
    lot: 'AV-2605',
    expiry: '2027-01-31',
    supplier: 'Maison Vrac',
  },
  {
    key: 'the',
    name: 'Thé vert sencha 100 g',
    category: 'Épicerie',
    kind: 'packaged',
    unit: 'piece',
    cost: E(42),
    price: 0,
    lot: 'TH-2605',
    expiry: '2027-12-31',
    gtin: '3760000000062',
  },
];

const PAST = [
  [
    '2026-05-29',
    [
      {
        method: 'card',
        lines: [
          ['lentilles', 2],
          ['riz', 1200],
        ],
      },
      {
        method: 'cash',
        lines: [
          ['pommes', 1500],
          ['miel', 1],
        ],
      },
    ],
  ],
  [
    '2026-05-30',
    [
      {
        method: 'card',
        lines: [
          ['pates', 3],
          ['amandes', 250],
        ],
      },
    ],
  ],
  [
    '2026-06-12',
    [
      {
        method: 'card',
        lines: [
          ['pommes', 2000],
          ['fraises', 4],
          ['lentilles', 3],
        ],
      },
      {
        method: 'cash',
        lines: [
          ['carottes', 1000],
          ['riz', 2000],
        ],
      },
      {
        method: 'cheque',
        lines: [
          ['miel', 2],
          ['amandes', 400],
        ],
      },
    ],
  ],
  [
    '2026-06-13',
    [
      {
        method: 'card',
        lines: [
          ['pommes', 1800],
          ['pates', 2],
          ['avoine', 900],
        ],
      },
      {
        method: 'cash',
        lines: [
          ['fraises', 6],
          ['carottes', 1500],
        ],
      },
    ],
  ],
];

export const TODAY_TICKETS = [
  {
    method: 'card',
    lines: [
      ['lentilles', 2],
      ['pommes', 1240],
    ],
  },
  {
    method: 'cash',
    lines: [
      ['miel', 1],
      ['riz', 750],
      ['fraises', 3],
    ],
  },
];

/** 'catalogue': products, lots, bins. 'full': plus history, closures and today's two sales. */
export async function seedStore(page, data, opts = {}) {
  await at(page, '2026-05-26T08:00:00+02:00');
  const products = opts.products ? PRODUCTS.filter((p) => opts.products(p)) : PRODUCTS;
  const seeded = await kilo(page, catalogue, { products });
  const ids = { ...seeded.ids, containers: seeded.containers, sups: seeded.sups };
  if (data === 'full') {
    for (const [day, tickets] of PAST) {
      await at(page, `${day}T11:00:00+02:00`);
      await kilo(page, sellIn, { ids: seeded.ids, tickets });
      if (day === '2026-06-13' && opts.lateZ) continue;
      await at(page, `${day}T19:30:00+02:00`);
      await kilo(page, closeIn, day);
    }
    await at(page, '2026-06-14T18:00:00+02:00');
    await kilo(
      page,
      async (k, id) => {
        const stock = await k.queries.stockByProduct();
        const of = (p) => stock.find((x) => x.productId === p);
        await k.recordLoss({
          lotId: of(id.courgettes).lots[0].lotId,
          qty: of(id.courgettes).quantity,
          reason: 'Abîmées',
        });
        await k.recordLoss({
          lotId: of(id.bananes).lots[0].lotId,
          qty: of(id.bananes).quantity - 800,
          reason: 'Trop mûres',
        });
        await k.saveLowStockThreshold(id.bananes, 2000);
      },
      seeded.ids,
    );
    if (opts.todaySales !== false) {
      await at(page, '2026-06-15T09:05:00+02:00');
      await kilo(page, sellIn, { ids: seeded.ids, tickets: TODAY_TICKETS });
    }
  }
  await at(page, '2026-06-15T09:20:00+02:00');
  await kilo(page, async (k) => k.recomputeGrid('opening'));
  return ids;
}
