import { expect, test, type Page } from '@playwright/test';
import { SYNC_ORIGIN, setStoreName, signInAsManager } from './helpers';
import { nav, scanLine, ticketLines, events, pay } from './register';

// M4 acceptance (docs/plans/m4-dynamic-compliance.md, K-POS-024): dynamic zone, frozen grid during a
// ticket, a simulated month closed and audited, store setup, outdated labels and lot recall.
// Everything the cashier or manager does goes through the screens. Catalogue, deliveries and past
// days are seeded through the app's own commands, reached with the page hook (?sim=1), under the
// page clock; nothing here writes events by hand.

interface HookKilo {
  createSupplier(i: { name: string }): Promise<{ id: string }>;
  createProduct(i: Record<string, unknown>): Promise<{ id: string }>;
  createSupplierProduct(i: Record<string, unknown>): Promise<{ id: string }>;
  openDelivery(i: Record<string, unknown>): Promise<{ id: string }>;
  addLine(id: string, line: Record<string, unknown>): Promise<unknown>;
  validateDelivery(id: string): Promise<{ ok: boolean }>;
  setManualPrice(productId: string, micros: number): Promise<unknown>;
  setSetting(key: string, value: string): Promise<unknown>;
  assignItemCode(productId: string, code: string): Promise<unknown>;
  recordInventory(i: { productId: string; countedQty: number }): Promise<unknown>;
  recomputeGrid(trigger: string): Promise<unknown>;
  completeSale(d: unknown): Promise<unknown>;
  closeDay(counted: number, float: number, day?: string): Promise<unknown>;
  queueWeighedLabel(i: Record<string, unknown>): Promise<{ id: string }>;
  printLabels(ids: string[]): Promise<unknown>;
  state(): Promise<{ lots: Map<string, { id: string; productId: string; lotNumber: string }> }>;
  queries: {
    catalogue(): Promise<{ product: { id: string }; price: { id: string } | null }[]>;
    printRecords(jobId: string): Promise<{ document?: { ean13?: string } }[]>;
  };
}
type HookWindow = Window & {
  __kiloTest?: { kilo: HookKilo | null };
  __tickets?: string[];
};

interface ProductSpec {
  key: string;
  name: string;
  kind: 'packaged' | 'produce' | 'bulk';
  saleUnit: 'piece' | 'kg';
  dlcKind: 'DLC' | 'DDM' | 'none';
  packs: number;
  expiry: string;
  priceMicros: number;
}

/** Creates the products, one delivery and the prices. Returns product ids by key. */
async function seedCatalogue(
  page: Page,
  date: string,
  products: ProductSpec[],
  deliveryNumber = 'BL-M4-1',
): Promise<Record<string, string>> {
  await page.waitForFunction(() => !!(window as HookWindow).__kiloTest?.kilo);
  return page.evaluate(
    async ({ date, products, deliveryNumber }) => {
      const k = (window as HookWindow).__kiloTest!.kilo!;
      const supplier = await k.createSupplier({ name: `Fournisseur ${deliveryNumber}` });
      const delivery = await k.openDelivery({
        supplierId: supplier.id,
        number: deliveryNumber,
        date,
      });
      const ids: Record<string, string> = {};
      for (const p of products) {
        const product = await k.createProduct({
          name: p.name,
          category: p.saleUnit === 'kg' ? 'Légumes' : 'Épicerie',
          kind: p.kind,
          saleUnit: p.saleUnit,
          vatBps: 550,
          allergens: [],
          defaultOrigin: 'France',
          dlcKind: p.dlcKind,
        });
        ids[p.key] = product.id;
        const sp = await k.createSupplierProduct({
          supplierId: supplier.id,
          productId: product.id,
          ...(p.saleUnit === 'kg' ? { packSizeGrams: 10_000 } : { packSizeUnits: 12_000 }),
          purchasePriceHtMicros: 10_000_000,
        });
        await k.addLine(delivery.id, {
          supplierProductId: sp.id,
          packCount: p.packs,
          ...(p.saleUnit === 'kg' ? { netWeightGrams: 10_000 * p.packs } : {}),
          priceMicros: 10_000_000,
          lotNumber: `LOT-${p.key}`,
          expiry: p.expiry,
          expiryKind: p.dlcKind === 'none' ? 'DLC' : p.dlcKind,
          origin: 'FR',
        });
      }
      const res = await k.validateDelivery(delivery.id);
      if (!res.ok) throw new Error('seed delivery rejected');
      for (const p of products) await k.setManualPrice(ids[p.key]!, p.priceMicros);
      return ids;
    },
    { date, products, deliveryNumber },
  );
}

/** One card ticket of unit lines, paid the exact amount from the given unit prices. */
async function sellCard(page: Page, items: [string, number][], prices: Record<string, number>) {
  const total = items.reduce((a, [id, qty]) => a + prices[id]! * qty, 0);
  await page.evaluate(
    async ({ items, total }) => {
      const k = (window as HookWindow).__kiloTest!.kilo!;
      const cat = await k.queries.catalogue();
      const snap = new Map(cat.map((c) => [c.product.id, c.price!.id] as const));
      await k.completeSale({
        lines: items.map(([productId, qty]) => ({
          kind: 'unit',
          productId,
          quantityMilli: qty * 1000,
          snapshotId: snap.get(productId)!,
        })),
        payments: [{ method: 'card', amountMicros: total }],
      });
    },
    { items, total },
  );
}

const nextDay = (iso: string, n: number) =>
  new Date(Date.parse(iso) + n * 86_400_000).toISOString();

async function openRegister(page: Page, start: string) {
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.clock.install({ time: new Date(start) });
  await page.goto('/?sim=1#/sale');
  await signInAsManager(page);
}

/** Captures the text of every receipt handed to window.print (the paper view shows for one render). */
async function captureReceipts(page: Page) {
  await page.addInitScript(() => {
    window.print = () => {
      const w = window as HookWindow;
      const el = document.querySelector('[data-testid="ticket-print"]');
      if (el) w.__tickets = [...(w.__tickets ?? []), el.textContent ?? ''];
    };
  });
}
const receipts = (page: Page) => page.evaluate(() => (window as HookWindow).__tickets ?? []);

const dynIds = (page: Page) =>
  page
    .getByTestId('dynamic-slot')
    .locator('[data-testid^="dyn-"]')
    .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset['testid']!));

const TODAY = '2026-03-16T08:00:00Z';
const HISTORY_START = '2026-03-02T08:00:00Z';

const HISTORY: ProductSpec[] = [
  {
    key: 'lentilles',
    name: 'Lentilles vertes 500 g',
    kind: 'packaged',
    saleUnit: 'piece',
    dlcKind: 'DDM',
    packs: 30,
    expiry: '2027-08-18',
    priceMicros: 2_500_000,
  },
  {
    key: 'pates',
    name: 'Pâtes torsades 500 g',
    kind: 'packaged',
    saleUnit: 'piece',
    dlcKind: 'DDM',
    packs: 30,
    expiry: '2027-08-18',
    priceMicros: 1_800_000,
  },
  {
    key: 'yaourt',
    name: 'Yaourt fermier',
    kind: 'packaged',
    saleUnit: 'piece',
    dlcKind: 'DLC',
    packs: 30,
    expiry: '2026-03-18',
    priceMicros: 1_200_000,
  },
  {
    key: 'fromage',
    name: 'Fromage frais',
    kind: 'packaged',
    saleUnit: 'piece',
    dlcKind: 'DLC',
    packs: 3,
    expiry: '2026-03-18',
    priceMicros: 3_500_000,
  },
  {
    key: 'rupture',
    name: 'Biscuits sablés',
    kind: 'packaged',
    saleUnit: 'piece',
    dlcKind: 'DDM',
    packs: 10,
    expiry: '2027-08-18',
    priceMicros: 3_000_000,
  },
];
const PRICES: Record<string, number> = {};

/** Fourteen days of sales, then today's delivery of a new product: the store the grid learns from. */
async function seedHistory(page: Page): Promise<Record<string, string>> {
  await page.clock.setSystemTime(new Date(HISTORY_START));
  const ids = await seedCatalogue(page, '2026-03-02', HISTORY);
  for (const p of HISTORY) PRICES[ids[p.key]!] = p.priceMicros;
  for (let d = 0; d < 14; d++) {
    await page.clock.setSystemTime(new Date(nextDay('2026-03-02T10:00:00Z', d)));
    await sellCard(
      page,
      [
        [ids['lentilles']!, 5],
        [ids['pates']!, 3],
        [ids['yaourt']!, 1],
        [ids['rupture']!, 4],
      ],
      PRICES,
    );
  }
  await page.clock.setSystemTime(new Date(TODAY));
  // The shelf is empty by a count: it was the best seller, and it must stay out of the zone.
  await page.evaluate(
    (id) =>
      (window as HookWindow).__kiloTest!.kilo!.recordInventory({ productId: id, countedQty: 0 }),
    ids['rupture']!,
  );
  const fresh = await seedCatalogue(
    page,
    '2026-03-16',
    [
      {
        key: 'the',
        name: 'Thé vert sencha',
        kind: 'packaged',
        saleUnit: 'piece',
        dlcKind: 'DDM',
        packs: 5,
        expiry: '2027-08-18',
        priceMicros: 6_000_000,
      },
    ],
    'BL-M4-2',
  );
  Object.assign(ids, fresh);
  PRICES[fresh['the']!] = 6_000_000;
  return ids;
}

test.describe('M4 acceptance', () => {
  test('(a) the dynamic zone fills from history with reason chips, never with an out-of-stock product', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await openRegister(page, HISTORY_START);
    await setStoreName(page);
    const ids = await seedHistory(page);
    await page.evaluate(() => (window as HookWindow).__kiloTest!.kilo!.recomputeGrid('opening'));
    await nav(page, 'Réglages');
    await nav(page, 'Vente');

    const zone = page.getByTestId('dynamic-slot');
    await expect(zone.locator('[data-testid^="dyn-"]').first()).toBeVisible();
    const shown = await dynIds(page);
    expect(shown).toContain(`dyn-${ids['lentilles']}`);
    expect(shown).toContain(`dyn-${ids['the']}`);
    // Invariant 8: the best seller of the history is out of stock, so it takes no slot.
    expect(shown).not.toContain(`dyn-${ids['rupture']}`);
    // Each tile of the zone carries a reason chip.
    for (const id of shown) {
      await expect(page.getByTestId(id)).toContainText(/Top ventes|Nouvel arrivage|À écouler/);
    }
    await expect(page.getByTestId(`dyn-${ids['lentilles']}`)).toContainText('Top ventes');
    await expect(page.getByTestId(`dyn-${ids['the']}`)).toContainText('Nouvel arrivage');
    await expect(page.getByTestId(`dyn-${ids['fromage']}`)).toContainText('À écouler');
    // The out-of-stock product is still sold from the catalogue, behind the confirmation.
    await expect(page.getByTestId(`tile-${ids['rupture']}`)).toHaveAttribute('data-stock', 'out');

    // With no ticket open, a top product that runs out leaves the zone at once (invariant 8).
    await page.evaluate(
      (id) =>
        (window as HookWindow).__kiloTest!.kilo!.recordInventory({ productId: id, countedQty: 0 }),
      ids['lentilles']!,
    );
    await expect(page.getByTestId(`dyn-${ids['lentilles']}`)).toHaveCount(0);
    await expect(page.getByTestId(`tile-${ids['lentilles']}`)).toHaveAttribute('data-stock', 'out');
  });

  test('(b) a delivery validated during a ticket changes nothing in the grid until it closes', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await openRegister(page, HISTORY_START);
    await setStoreName(page);
    const ids = await seedHistory(page);
    await page.evaluate(() => (window as HookWindow).__kiloTest!.kilo!.recomputeGrid('opening'));
    await nav(page, 'Réglages');
    await nav(page, 'Vente');
    await expect(page.getByTestId(`dyn-${ids['lentilles']}`)).toBeVisible();
    const before = await dynIds(page);

    // A ticket is open.
    await page.getByTestId(`dyn-${ids['lentilles']}`).click();
    await expect(ticketLines(page)).toHaveCount(1);

    // A delivery of a new product is validated meanwhile (a new arrival would take a top slot).
    await page.clock.setSystemTime(new Date('2026-03-16T09:00:00Z'));
    const arrival = await seedCatalogue(
      page,
      '2026-03-16',
      [
        {
          key: 'miel',
          name: 'Miel de fleurs',
          kind: 'packaged',
          saleUnit: 'piece',
          dlcKind: 'DDM',
          packs: 4,
          expiry: '2028-01-31',
          priceMicros: 7_500_000,
        },
      ],
      'BL-M4-3',
    );
    const newTile = `dyn-${arrival['miel']}`;
    // It is in the catalogue at once, but the zone keeps the grid of the moment the ticket opened.
    await expect(page.getByTestId(`tile-${arrival['miel']}`)).toBeVisible();
    await expect(page.getByTestId(newTile)).toHaveCount(0);
    expect(await dynIds(page)).toEqual(before);
    await page.waitForTimeout(500);
    expect(await dynIds(page)).toEqual(before);

    // The ticket closes: the grid computed by the delivery now shows.
    await pay(page, {
      payments: [{ method: 'card', amountMicros: PRICES[ids['lentilles']!]! }],
      totalMicros: PRICES[ids['lentilles']!]!,
    });
    await expect(page.getByText(/Ticket n° \d+ validé/)).toBeVisible();
    await expect(page.getByTestId(newTile)).toBeVisible();
    expect(await dynIds(page)).not.toEqual(before);
    expect(await dynIds(page)).toContain(newTile);
  });

  test('(c) a month of daily Z is closed, the chain audits clean, the archive is listed, receipts are signed', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await captureReceipts(page);
    // The server archive endpoints (contract of K-PLT-038): one closed month, fixed NDJSON body.
    const archiveBody = '{"type":"archive.manifest","month":"2026-09"}\n';
    await page.route(new RegExp(`^${SYNC_ORIGIN}/v1/stores/[^/]+/archives`), async (route) => {
      const headers = {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'authorization, content-type',
        'access-control-allow-methods': 'GET, OPTIONS',
      };
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (req.url().endsWith('/archives'))
        return route.fulfill({
          status: 200,
          headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify({
            archives: [
              {
                month: '2026-09',
                deviceId: 'dev-e2e',
                eventCount: 120,
                createdAt: '2026-10-01T02:00:00Z',
                manifestSignature: 'sig-e2e',
              },
            ],
          }),
        });
      return route.fulfill({
        status: 200,
        headers: { ...headers, 'content-type': 'application/x-ndjson' },
        body: archiveBody,
      });
    });
    await openRegister(page, '2026-09-01T07:00:00Z');
    await setStoreName(page);
    const ids = await seedCatalogue(page, '2026-09-01', [
      {
        key: 'lentilles',
        name: 'Lentilles vertes 500 g',
        kind: 'packaged',
        saleUnit: 'piece',
        dlcKind: 'DDM',
        packs: 40,
        expiry: '2027-08-18',
        priceMicros: 2_500_000,
      },
      {
        key: 'pates',
        name: 'Pâtes torsades 500 g',
        kind: 'packaged',
        saleUnit: 'piece',
        dlcKind: 'DDM',
        packs: 40,
        expiry: '2027-08-18',
        priceMicros: 1_800_000,
      },
    ]);
    const prices = { [ids['lentilles']!]: 2_500_000, [ids['pates']!]: 1_800_000 };

    // September: a few tickets and the Z of every business day, through the commands.
    for (let day = 1; day <= 28; day++) {
      const at = `2026-09-${String(day).padStart(2, '0')}T10:00:00Z`;
      await page.clock.setSystemTime(new Date(at));
      await sellCard(page, [[ids['lentilles']!, 2]], prices);
      await sellCard(
        page,
        [
          [ids['pates']!, 1],
          [ids['lentilles']!, 1],
        ],
        prices,
      );
      await page.evaluate(([d]) => (window as HookWindow).__kiloTest!.kilo!.closeDay(0, 0, d), [
        at.slice(0, 10),
      ] as [string]);
    }

    // October 1st: the manager closes the month on the Conformité screen.
    await page.clock.setSystemTime(new Date('2026-10-01T08:00:00Z'));
    await nav(page, 'Conformité');
    const closures = page.getByTestId('closures-panel');
    await closures.getByRole('button', { name: 'Clôturer le mois 2026-09' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Clôturer le mois 2026-09' })
      .click();
    await expect(page.getByText('Mois 2026-09 clôturé.')).toBeVisible();

    // The audit of the chain has no blocking item.
    await page.getByRole('button', { name: 'Lancer l’audit' }).click();
    await expect(page.getByText(/Aucune anomalie bloquante/)).toBeVisible();
    await expect(page.getByTestId('audit-signature')).toContainText('Conforme');
    await expect(page.getByTestId('audit-z_totals')).toContainText('Conforme');
    await expect(page.getByTestId('audit-period_totals')).toContainText('Conforme');

    // The archive of the month is listed and downloads (the server is stubbed).
    const archives = page.getByTestId('archives-panel');
    await expect(archives.getByRole('cell', { name: '2026-09', exact: true })).toBeVisible();
    const download = page.waitForEvent('download');
    await archives.getByRole('button', { name: 'Télécharger 2026-09 (dev-e2e)' }).click();
    expect((await download).suggestedFilename()).toBe('kilo-store-e2e-2026-09-dev-e2e.jsonl');
    await expect(page.getByText('Archive 2026-09 (dev-e2e) téléchargée.')).toBeVisible();

    // A receipt carries its signature fingerprint; a reprint is « DUPLICATA n° 1 ».
    await nav(page, 'Vente');
    await page.getByTestId(`tile-${ids['lentilles']}`).click();
    await expect(ticketLines(page)).toHaveCount(1);
    await page.getByRole('button', { name: /^Encaisser/ }).click();
    const view = page.getByTestId('payment-view');
    await view.getByRole('switch', { name: 'Imprimer le ticket' }).check();
    await view
      .getByRole('group', { name: 'Mode de paiement' })
      .getByRole('button', { name: 'Carte', exact: true })
      .click();
    await view.getByRole('button', { name: 'Paiement accepté' }).click();
    const done = page.getByText(/Ticket n° \d+ validé/);
    await expect(done).toBeVisible();
    const number = /Ticket n° (\d+) validé/.exec(await done.innerText())![1]!;
    await expect.poll(async () => (await receipts(page)).length).toBe(1);
    const first = (await receipts(page))[0]!;
    expect(first).toMatch(/Signature : \S+/);
    expect(first).not.toContain('DUPLICATA');
    const fingerprint = /Signature : (\S+)/.exec(first)![1]!;

    await nav(page, 'Retours');
    await page.getByLabel('N° du ticket').fill(number);
    await page
      .locator('tbody tr')
      .filter({ has: page.locator('td:first-child', { hasText: new RegExp(`^${number}$`) }) })
      .click();
    await page.getByRole('button', { name: 'Imprimer un duplicata' }).click();
    await expect.poll(async () => (await receipts(page)).length).toBe(2);
    const copy = (await receipts(page))[1]!;
    expect(copy).toContain('DUPLICATA n° 1');
    expect(copy).toContain(fingerprint);
    // Every event of the month, the closures and the receipt are still one clean chain.
    await nav(page, 'Conformité');
    await page.getByRole('button', { name: /Lancer l’audit|Relancer l’audit/ }).click();
    await expect(page.getByText(/Aucune anomalie bloquante/)).toBeVisible();
    const log = await events(page);
    expect(log.filter((e) => e.type === 'day.closed')).toHaveLength(28);
    expect(log.filter((e) => e.type === 'month.closed')).toHaveLength(1);
  });

  test('(d) a store without a name cannot sell until the manager completes the guided setup', async ({
    page,
  }) => {
    await page.route(/openfoodfacts\.org/, (route) => route.abort());
    await page.goto('/?sim=1#/sale');
    await signInAsManager(page);
    await seedCatalogue(page, '2026-03-02', [HISTORY[0]!]);

    // The till is replaced by the guided setup, with the legal mentions pre-filled.
    const guide = page.getByTestId('store-setup');
    await expect(guide).toBeVisible();
    await expect(page.getByTestId('catalogue-grid')).toHaveCount(0);
    await expect(guide.getByLabel('Message de pied de ticket')).toHaveValue(
      'Merci de votre visite',
    );
    await expect(guide.getByLabel('Mention TVA')).not.toHaveValue('');
    await expect(guide.getByLabel('Mention sur les retours')).not.toHaveValue('');
    await expect(guide.getByLabel('Mention du logiciel de caisse')).not.toHaveValue('');
    // Nothing sells at the command level either.
    const refused = await page.evaluate(async () => {
      const k = (window as HookWindow).__kiloTest!.kilo!;
      const cat = await k.queries.catalogue();
      try {
        await k.completeSale({
          lines: [
            {
              kind: 'unit',
              productId: cat[0]!.product.id,
              quantityMilli: 1000,
              snapshotId: cat[0]!.price!.id,
            },
          ],
          payments: [{ method: 'card', amountMicros: 2_500_000 }],
        });
        return 'sold';
      } catch (e) {
        return (e as { code?: string }).code ?? String(e);
      }
    });
    expect(refused).toBe('store_not_configured');
    // An empty name is refused by the form.
    await guide.getByRole('button', { name: 'Enregistrer le magasin' }).click();
    await expect(
      guide.getByText('Saisissez le nom du magasin pour ouvrir la caisse.'),
    ).toBeVisible();

    await setStoreName(page);
    await expect(guide).toBeHidden();
    await expect(page.getByTestId('catalogue-grid')).toBeVisible();
    const sold = await page.evaluate(async () => {
      const k = (window as HookWindow).__kiloTest!.kilo!;
      const cat = await k.queries.catalogue();
      await k.completeSale({
        lines: [
          {
            kind: 'unit',
            productId: cat[0]!.product.id,
            quantityMilli: 1000,
            snapshotId: cat[0]!.price!.id,
          },
        ],
        payments: [{ method: 'card', amountMicros: 2_500_000 }],
      });
      return true;
    });
    expect(sold).toBe(true);
  });

  test('(e) a price change queues the labels to replace, and an outdated label is charged at the current price', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.route(/openfoodfacts\.org/, (route) => route.abort());
    await page.goto('/?sim=1#/sale');
    await signInAsManager(page);
    await setStoreName(page);
    const ids = await seedCatalogue(page, '2026-03-02', [
      {
        key: 'tomates',
        name: 'Tomates grappe',
        kind: 'produce',
        saleUnit: 'kg',
        dlcKind: 'DLC',
        packs: 1,
        expiry: '2027-08-18',
        priceMicros: 4_000_000,
      },
    ]);
    // A label printed at 4,00 EUR/kg for 742 g (2,97 EUR) is stuck on a bag.
    const ean = await page.evaluate(async (productId) => {
      const k = (window as HookWindow).__kiloTest!.kilo!;
      await k.assignItemCode(productId, '12345');
      const lot = [...(await k.state()).lots.values()].find((l) => l.productId === productId)!;
      const job = await k.queueWeighedLabel({ productId, lotId: lot.id, netGrams: 742 });
      await k.printLabels([job.id]);
      return (await k.queries.printRecords(job.id))[0]!.document!.ean13!;
    }, ids['tomates']!);
    expect(ean).toMatch(/^\d{13}$/);

    // The price rises to 5,00 EUR/kg: the bag label must be replaced.
    await page.evaluate(
      (id) => (window as HookWindow).__kiloTest!.kilo!.setManualPrice(id, 5_000_000),
      ids['tomates']!,
    );
    await nav(page, 'Étiquettes');
    const replace = page.getByTestId('queue-replace');
    await expect(replace).toBeVisible();
    await expect(
      replace.getByRole('heading', { name: 'Étiquettes à remplacer (1)' }),
    ).toBeVisible();
    await expect(replace.locator('[data-testid^="queue-item-"]')).toHaveCount(1);
    await expect(
      page.getByRole('button', { name: 'Imprimer les étiquettes à remplacer (1)' }),
    ).toBeVisible();

    // The old label still scans at the till: current price (3,71 EUR) and the warning.
    await nav(page, 'Vente');
    await expect(page.getByTestId('catalogue-grid')).toBeVisible();
    await scanLine(page, ean, 1);
    const panel = page.getByTestId('ticket-panel');
    await expect(panel.getByText('Étiquette périmée : prix actuel appliqué')).toBeVisible();
    await expect(panel.getByText(/3,71/).first()).toBeVisible();
    await pay(page, {
      payments: [{ method: 'card', amountMicros: 3_710_000 }],
      totalMicros: 3_710_000,
    });
    await expect(page.getByText(/Ticket n° \d+ validé/)).toBeVisible();
    const sale = (await events(page)).filter((e) => e.type === 'sale.completed').pop()!;
    const line = (sale.payload['sale'] as { lines: Record<string, unknown>[] }).lines[0]!;
    expect(line).toMatchObject({ totalMicros: 3_710_000, labelPriceOutdated: true, ean13: ean });
  });

  test('(f) a lot recall lists the sales of the lot in under 30 s', async ({ page }) => {
    test.setTimeout(180_000);
    await openRegister(page, HISTORY_START);
    await setStoreName(page);
    const ids = await seedHistory(page);

    const started = Date.now();
    await nav(page, 'Registre');
    await page.getByRole('searchbox').fill('LOT-lentilles');
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await page.locator('tbody tr').first().click();
    const trace = page.getByTestId('lot-trace');
    await expect(trace).toBeVisible();
    // One ticket a day sold this lot over the 14 days of history.
    await expect(trace.getByText('Vente').first()).toBeVisible();
    await expect(trace.getByText('Vente')).toHaveCount(14);
    await expect(trace.getByText('Vendu')).toBeVisible();
    const elapsed = Date.now() - started;
    console.log(
      `M4 acceptance (f): recall of ${ids['lentilles']} lot in ${elapsed} ms (budget 30000)`,
    );
    expect(elapsed).toBeLessThan(30_000);
  });
});
