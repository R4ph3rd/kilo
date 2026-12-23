import { expect, test, type Page } from '@playwright/test';
import { setStoreName, signInAsManager, openCatalogue } from './helpers';
import {
  events,
  fillBin,
  nav,
  ownEvents,
  pay,
  refundTicket,
  replayTicket,
  scanLine,
  seed,
  setLayout,
  ticketLines,
  typeKeys,
  type Tally,
} from './register';
import {
  itemCodes,
  keypad,
  labelCode,
  loadSalesDay,
  replayable,
  seedEvents,
  wholeLineRefund,
  zOf,
  type FxTicket,
} from './sales-day';

// M2 acceptance (docs/plans/m2-checkout.md): the replayed day with a zero-gap Z, four hours without
// network, and the two latency budgets. Everything is driven through the screens; the page hook
// (?sim=1) only seeds the catalogue and reads the event log back.

const day = loadSalesDay();
const codes = itemCodes(day);
const BARQUETTE = codes.get('barquette-fraises')!;
/** The replayed subset: the first tickets the UI can express (no fractional pieces). */
const SUBSET_SIZE = 34;
const START = '2026-11-17T06:00:00Z';

const status = (page: Page) => page.locator('header').getByRole('status');

async function openRegister(page: Page) {
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.clock.install({ time: new Date(START) });
  await page.goto('/?sim=1#/sale');
  const server = await signInAsManager(page);
  await setStoreName(page);
  await seed(page, seedEvents(day));
  await openCatalogue(page);
  await expect(page.getByTestId('catalogue-grid')).toBeVisible();
  return server;
}

/** One quick cash ticket of a label-priced line (the scan path), for the offline and budget scenarios. */
async function labelSale(page: Page, n: number, amountMicros = 3_500_000) {
  await scanLine(page, labelCode(BARQUETTE, amountMicros / 10_000), 1);
  await pay(page, { payments: [{ method: 'cash', amountMicros }], totalMicros: amountMicros });
  await expect(page.getByText(new RegExp(`Ticket n° ${n} validé`))).toBeVisible();
}

test('M2 (a): a replayed day through the UI closes with a Z equal to the fixture, gap zero', async ({
  page,
}) => {
  test.setTimeout(900_000);
  await openRegister(page);

  const subset = day.tickets.filter(replayable).slice(0, SUBSET_SIZE);
  expect(subset.length).toBe(SUBSET_SIZE);
  const uiNumber = new Map(subset.map((t, i) => [t.number, i + 1]));
  const refunds = day.refunds.filter(
    (r) => uiNumber.has(r.ticketNumber) && wholeLineRefund(r, day.tickets),
  );

  // The replayed subset covers what the brief asks for: every sales mode, refunds, a hold, a void.
  expect(new Set(subset.flatMap((t) => t.modes))).toEqual(
    new Set(['unit', 'weight', 'label_price', 'label_weight', 'free']),
  );
  expect(refunds.length).toBeGreaterThanOrEqual(2);
  expect(subset.some((t) => t.held)).toBe(true);
  expect(subset.some((t) => t.cancelledLineIndexes.length > 0)).toBe(true);
  expect(subset.some((t) => t.expected.changeMicros > 0)).toBe(true);
  expect(subset.some((t) => t.payments.length > 1)).toBe(true);

  // The method that builds the expected Z is the fixture's own: on the whole day it gives expectedZ.
  const whole = zOf(day.tickets, day.refunds, day.openingFloatMicros);
  expect(whole).toMatchObject({
    salesCount: day.expectedZ.salesCount,
    refundsCount: day.expectedZ.refundsCount,
    cancelledLinesCount: day.expectedZ.cancelledLinesCount,
    salesTotalMicros: day.expectedZ.salesTotalMicros,
    refundsTotalMicros: day.expectedZ.refundsTotalMicros,
    netTotalMicros: day.expectedZ.netTotalMicros,
    byMethod: day.expectedZ.byMethod,
    byVat: day.expectedZ.byVat,
    cashExpectedMicros: day.expectedZ.cashExpectedMicros,
  });
  const expected = zOf(subset, refunds, day.openingFloatMicros);

  // Timeline: bin fills, tickets and refunds in the order of the day.
  type Step =
    | { at: string; kind: 'fill'; bin: string; lot: string; qty: number }
    | { at: string; kind: 'ticket'; ticket: FxTicket }
    | { at: string; kind: 'refund'; refund: (typeof refunds)[number] };
  const lastAt = subset[subset.length - 1]!.validatedAt;
  const steps: Step[] = [
    ...day.catalogue.bins.flatMap((b) =>
      b.fills
        .filter((f) => f.at <= lastAt)
        .map((f): Step => ({ at: f.at, kind: 'fill', bin: b.id, lot: f.lotId, qty: f.quantity })),
    ),
    ...subset.map((ticket): Step => ({ at: ticket.validatedAt, kind: 'ticket', ticket })),
    ...refunds.map((refund): Step => ({ at: refund.at, kind: 'refund', refund })),
  ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.kind === 'fill' ? -1 : 0));

  const tally: Tally = { outOfStock: 0 };
  for (const s of steps) {
    if (s.kind === 'fill') {
      await page.clock.setSystemTime(new Date(s.at));
      await fillBin(page, s.bin, s.lot, s.qty);
    } else if (s.kind === 'ticket') {
      await replayTicket(page, s.ticket, uiNumber.get(s.ticket.number)!, codes, tally);
    } else {
      await page.clock.setSystemTime(new Date(s.at));
      const ticket = day.tickets.find((t) => t.number === s.refund.ticketNumber)!;
      await refundTicket(page, uiNumber.get(ticket.number)!, ticket, s.refund);
    }
  }

  // Each ticket as the register recorded it: total, change and VAT of the fixture.
  const log = await events(page);
  const sold = log
    .filter((e) => e.type === 'sale.completed')
    .map(
      (e) =>
        e.payload.sale as never as {
          totalMicros: number;
          changeMicros: number | null;
          vat: unknown;
          ticketNumber: number;
        },
    );
  expect(sold.map((s) => s.totalMicros)).toEqual(subset.map((t) => t.expected.totalMicros));
  expect(sold.map((s) => s.changeMicros ?? 0)).toEqual(subset.map((t) => t.expected.changeMicros));
  expect(sold.map((s) => s.vat)).toEqual(subset.map((t) => t.expected.vat));
  const back = log.filter((e) => e.type === 'sale.refunded').map((e) => e.payload.totalMicros);
  expect(back).toEqual(refunds.map((r) => r.amountMicros));

  // The Z, with the counted cash the fixture implies for the subset.
  await page.clock.setSystemTime(new Date('2026-11-17T19:45:00Z'));
  await nav(page, 'Clôture Z');
  await page.getByLabel('Fond de caisse').fill(keypad(day.openingFloatMicros));
  await expect(page.getByText(`${subset.length} tickets`)).toBeVisible();
  await typeKeys(page.getByRole('main'), keypad(expected.cashExpectedMicros));
  await expect(page.getByText('Aucun écart de caisse')).toBeVisible();
  await page.getByRole('button', { name: /Clôturer/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clôturer' }).click();
  await expect(page.getByText(/Journée du .* clôturée/)).toBeVisible();

  const closed = (await events(page)).filter((e) => e.type === 'day.closed');
  expect(closed).toHaveLength(1);
  const payload = closed[0]!.payload as {
    z: typeof expected;
    countedCashMicros: number;
    cashGapMicros: number;
  };
  expect(payload.cashGapMicros).toBe(0);
  expect(payload.countedCashMicros).toBe(expected.cashExpectedMicros);
  expect(payload.z).toMatchObject({
    salesCount: expected.salesCount,
    refundsCount: expected.refundsCount,
    abandonedCount: 0,
    cancelledLinesCount: expected.cancelledLinesCount,
    salesTotalMicros: expected.salesTotalMicros,
    refundsTotalMicros: expected.refundsTotalMicros,
    netTotalMicros: expected.netTotalMicros,
    byMethod: expected.byMethod,
    byVat: expected.byVat,
    cashExpectedMicros: expected.cashExpectedMicros,
  });
  console.log(
    `M2 acceptance (a): ${subset.length} tickets (fixture ${subset[0]!.number}..${subset[subset.length - 1]!.number}), ` +
      `${refunds.length} refunds, net ${expected.netTotalMicros / 1_000_000} EUR, cash gap 0, ` +
      `${tally.outOfStock} out-of-stock confirmations`,
  );
});

test('M2 (b): four hours without network, sales keep working, every event reaches the server once', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const server = await openRegister(page);
  await setLayout(page, 'price');

  // Online first: the seed reaches the server and the top bar settles.
  await expect(async () => {
    await page.clock.runFor(16_000);
    await expect(status(page)).toContainText('Synchronisé', { timeout: 1_000 });
    await expect(status(page)).not.toContainText('en attente', { timeout: 1_000 });
  }).toPass({ timeout: 60_000 });
  const online = server.received.length;
  expect(online).toBeGreaterThan(0);

  await server.setReachable(false);
  const pending: number[] = [];
  for (let hour = 0; hour < 4; hour++) {
    await labelSale(page, hour + 1);
    // An hour passes: the engine's next attempt fails and the top bar says what is waiting.
    await page.clock.fastForward('01:00:00');
    await expect(status(page)).toContainText(/Hors ligne · [1-9]\d* en attente/, {
      timeout: 15_000,
    });
    pending.push(Number(/(\d+) en attente/.exec((await status(page).textContent()) ?? '')![1]));
  }
  console.log(`M2 acceptance (b): pending after each offline hour: ${pending.join(', ')}`);
  for (let i = 1; i < pending.length; i++) expect(pending[i]).toBeGreaterThan(pending[i - 1]!);
  expect(server.received.length).toBe(online);

  await server.setReachable(true);
  await expect(async () => {
    await page.clock.runFor(16_000);
    await expect(status(page)).toContainText('Synchronisé', { timeout: 1_000 });
    await expect(status(page)).not.toContainText('en attente', { timeout: 1_000 });
  }).toPass({ timeout: 60_000 });

  // Exactly once: the server holds each event of this device a single time, none missing.
  const own = await ownEvents(page);
  const keys = server.received.map((e) => `${e.deviceId}#${e.seq}`);
  expect(new Set(keys).size).toBe(keys.length);
  expect(keys.sort()).toEqual(own.map((e) => `${e.deviceId}#${e.seq}`).sort());
  expect(own.filter((e) => e.type === 'sale.completed')).toHaveLength(4);
});

/** Marks, taken inside the page with performance.now, so the numbers carry no test-runner latency. */
interface Perf {
  enter: number;
  added: number[];
  validated: number;
  lines: number;
}
type PerfWindow = Window & { __perf?: Perf };

test('M2 (c): add-line p95 under 300 ms, validation under 3 s after the last scan', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.goto('/?sim=1#/sale');
  await signInAsManager(page);
  await setStoreName(page);
  await seed(page, seedEvents(day));
  await setLayout(page, 'price');
  await openCatalogue(page);
  await expect(page.getByTestId('catalogue-grid')).toBeVisible();

  await page.evaluate(() => {
    const w = window as PerfWindow;
    const perf: Perf = { enter: 0, added: [], validated: 0, lines: 0 };
    w.__perf = perf;
    // Capture phase: the stamp is taken before the register's own handler reads the burst.
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Enter') perf.enter = performance.now();
      },
      true,
    );
    new MutationObserver(() => {
      const n = document.querySelectorAll(
        '[data-testid="ticket-panel"] [aria-label^="Annuler la ligne"]',
      ).length;
      if (n > perf.lines) perf.added.push(performance.now() - perf.enter);
      perf.lines = n;
      if (perf.validated === 0 && /Ticket n° \d+ validé/.test(document.body.textContent ?? ''))
        perf.validated = performance.now();
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });

  const LINES = 20;
  for (let i = 1; i <= LINES; i++) {
    await scanLine(page, labelCode(BARQUETTE, 100 + i), i);
  }
  await expect(ticketLines(page)).toHaveCount(LINES);
  await page.getByRole('button', { name: /^Encaisser/ }).click();
  const view = page.getByTestId('payment-view');
  await view
    .getByRole('group', { name: 'Mode de paiement' })
    .getByRole('button', { name: 'Carte', exact: true })
    .click();
  await view.getByRole('button', { name: 'Paiement accepté' }).click();
  await expect(page.getByText(/Ticket n° 1 validé/)).toBeVisible();

  const perf = await page.evaluate(() => (window as PerfWindow).__perf!);
  expect(perf.added).toHaveLength(LINES);
  const sorted = [...perf.added].sort((a, b) => a - b);
  const p95 = sorted[Math.ceil(0.95 * sorted.length) - 1]!;
  const validation = perf.validated - perf.enter;
  const line = (n: number) => n.toFixed(1);
  const summary =
    `M2 acceptance (c): add-line over ${LINES} scans p50 ${line(sorted[9]!)} ms, p95 ${line(p95)} ms, max ${line(sorted[LINES - 1]!)} ms (budget 300); ` +
    `validation after the last scan ${line(validation)} ms (budget 3000, includes the runner's three clicks)`;
  console.log(summary);
  test.info().annotations.push({ type: 'budgets', description: summary });
  expect(p95).toBeLessThan(300);
  expect(validation).toBeGreaterThan(0);
  expect(validation).toBeLessThan(3000);
});
