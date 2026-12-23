import { expect, type Locator, type Page } from '@playwright/test';
import { scan, openCatalogue } from './helpers';
import {
  discountKeys,
  keypad,
  labelCode,
  type FxLine,
  type FxTicket,
  type SeedDraft,
} from './sales-day';

/** What `?sim=1` publishes on the page (apps/desktop/src/app/testHook.ts), as the e2e needs it. */
interface Hook {
  store: {
    deviceId?: string;
    appendMany(d: unknown[]): Promise<unknown[]>;
    all(): Promise<StoredEvent[]>;
    ownAfter(seq: number): Promise<StoredEvent[]>;
  };
  kilo: {
    fillContainer(i: { containerId: string; lotId: string; qty: number }): Promise<unknown>;
    setSetting(key: string, value: string): Promise<unknown>;
  } | null;
}
export interface StoredEvent {
  type: string;
  seq: number;
  deviceId: string;
  payload: Record<string, unknown>;
}
type HookWindow = Window & { __kiloTest?: Hook };

const nav = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
export { nav };

const WEIGHED_LAYOUT_KEY = 'pos.weighedLayout';
export const LAYOUT = { price: '2IIIIIPPPPPPC', weight: '2IIIIIWWWWWWC' } as const;

/** Appends the seed events (catalogue, prices, lots, bins) to the signed-in register's store. */
export async function seed(page: Page, events: SeedDraft[]) {
  await page.waitForFunction(() => !!(window as HookWindow).__kiloTest?.kilo);
  await page.evaluate(
    (drafts) => (window as HookWindow).__kiloTest!.store.appendMany(drafts),
    events,
  );
}

export async function fillBin(page: Page, containerId: string, lotId: string, qty: number) {
  await page.evaluate((i) => (window as HookWindow).__kiloTest!.kilo!.fillContainer(i), {
    containerId,
    lotId,
    qty,
  });
}

/** Switches the store's weighed-label layout and waits until the Vente screen has read it. */
export async function setLayout(page: Page, kind: keyof typeof LAYOUT) {
  const sale = page.getByTestId(`catalogue-${kind}-labels`);
  if ((await sale.count()) > 0) return;
  await page.evaluate(
    ([key, value]) => (window as HookWindow).__kiloTest!.kilo!.setSetting(key!, value!),
    [WEIGHED_LAYOUT_KEY, LAYOUT[kind]],
  );
  await sale.waitFor({ state: 'visible' });
}

export async function events(page: Page): Promise<StoredEvent[]> {
  return page.evaluate(() => (window as HookWindow).__kiloTest!.store.all());
}

export async function ownEvents(page: Page): Promise<StoredEvent[]> {
  return page.evaluate(() => (window as HookWindow).__kiloTest!.store.ownAfter(0));
}

export const ticketLines = (page: Page): Locator =>
  page.getByTestId('ticket-panel').locator('.kl-line');

/** Reveals the swipe actions of a ticket line from the keyboard (Enter on the focused line). */
export async function openLineActions(page: Page, index: number): Promise<Locator> {
  const swipe = ticketLines(page)
    .nth(index)
    .locator(
      'xpath=ancestor::div[contains(concat(" ",normalize-space(@class)," ")," kl-swipe ")][1]',
    );
  await swipe.locator('.kl-swipe__fg').focus();
  await page.keyboard.press('Enter');
  await expect(swipe).toHaveClass(/is-open/);
  return swipe;
}

export async function typeKeys(scope: Locator, keys: string) {
  for (const k of keys) await scope.getByRole('button', { name: k, exact: true }).click();
}

/** The ticket panel shows the line n, as a scanner or a tile put it there. */
async function lineCount(page: Page, n: number) {
  await expect(ticketLines(page)).toHaveCount(n);
}

/**
 * Types a code like the scanner and waits for the line. A burst the machine cut in two (the 50 ms
 * gap of useScanner) is read as an unknown code and adds nothing, so it is scanned again.
 */
export async function scanLine(page: Page, code: string, lineNo: number) {
  for (let attempt = 1; ; attempt++) {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await scan(page, code);
    try {
      await expect(ticketLines(page)).toHaveCount(lineNo, { timeout: 2_000 });
      return;
    } catch (e) {
      if (attempt >= 3) throw e;
    }
  }
}

export interface Tally {
  /** Times the « rupture » confirmation had to be accepted. */
  outOfStock: number;
}

async function acceptOutOfStock(page: Page, tally: Tally) {
  const dialog = page.getByRole('dialog', { name: 'Vendre un produit en rupture ?' });
  if (await dialog.isVisible()) {
    tally.outOfStock++;
    await dialog.getByRole('button', { name: 'Vendre', exact: true }).click();
  }
}

const kg3 = (g: number) => `${Math.floor(g / 1000)},${String(g % 1000).padStart(3, '0')}`;

async function applyDiscount(page: Page, d: NonNullable<FxLine['discount']>) {
  const dialog = page.getByRole('dialog');
  if (d.type === 'amount')
    await dialog.getByRole('button', { name: 'Montant', exact: true }).click();
  await typeKeys(dialog, discountKeys(d));
  await dialog.getByRole('button', { name: /^Appliquer/ }).click();
  await expect(dialog).toBeHidden();
}

/** Adds fixture line `lineNo - 1` (1-based count after the add) to the open ticket through the UI. */
async function addLine(
  page: Page,
  line: FxLine,
  lineNo: number,
  codes: Map<string, string>,
  tally: Tally,
) {
  switch (line.kind) {
    case 'unit': {
      const n = (line.quantityMilli as number) / 1000;
      // No quantity selector any more: consecutive taps on the tile merge into one line.
      for (let i = 0; i < n; i++) {
        await openCatalogue(page);
        await page.getByTestId(`tile-${line.productId}`).click();
        // A product out of stock is counted once per line, not once per tap.
        await acceptOutOfStock(page, i === 0 ? tally : { ...tally });
      }
      break;
    }
    case 'weight': {
      await openCatalogue(page);
      await page.getByTestId(`tile-${line.productId}`).click();
      await acceptOutOfStock(page, tally);
      const weigh = page.getByTestId('weigh-panel');
      await expect(weigh).toBeVisible();
      const weight = page.getByLabel('Poids simulé (g)');
      // Empty first: the same weight twice in a row must still reach the scale as a new reading.
      await weight.fill('');
      await weight.fill(String(line.grossGrams));
      await page.getByRole('switch', { name: 'Poids stable' }).check();
      const tare = line.tareGrams ?? 0;
      if (tare > 0) await page.getByLabel('Tare saisie').fill(kg3(tare));
      await weigh.getByRole('button', { name: 'Ajouter au ticket' }).click();
      break;
    }
    case 'label_price': {
      await setLayout(page, 'price');
      await scanLine(
        page,
        labelCode(codes.get(line.productId as string)!, (line.amountMicros as number) / 10_000),
        lineNo,
      );
      await acceptOutOfStock(page, tally);
      break;
    }
    case 'label_weight': {
      await setLayout(page, 'weight');
      await scanLine(
        page,
        labelCode(codes.get(line.productId as string)!, line.grams as number),
        lineNo,
      );
      await acceptOutOfStock(page, tally);
      break;
    }
    case 'free': {
      await page
        .getByRole('group', { name: 'Mode de vente' })
        .getByRole('button', { name: 'Montant libre', exact: true })
        .click();
      const panel = page.getByTestId('free-panel');
      await panel.getByLabel('Catégorie').selectOption(line.categoryId as string);
      await panel.getByLabel('TVA').selectOption(String(line.vatBps));
      await typeKeys(panel, keypad(line.amountMicros as number));
      await panel.getByRole('button', { name: /^Ajouter/ }).click();
      break;
    }
  }
  await lineCount(page, lineNo);
}

const METHOD = { cash: 'Espèces', card: 'Carte', cheque: 'Chèque' } as const;
const VALIDATE = { cash: 'Valider le ticket', card: 'Paiement accepté', cheque: 'Chèque reçu' };

/** Encaisser: partial payments first, then the last one with the cash received. */
export async function pay(page: Page, t: Pick<FxTicket, 'payments'> & { totalMicros: number }) {
  await page.getByRole('button', { name: /^Encaisser/ }).click();
  const view = page.getByTestId('payment-view');
  await expect(view).toBeVisible();
  let rest = t.totalMicros;
  for (const p of t.payments.slice(0, -1)) {
    await view.getByRole('button', { name: 'Paiement partiel' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: METHOD[p.method], exact: true }).click();
    await typeKeys(dialog, keypad(p.amountMicros));
    await dialog.getByRole('button', { name: /^Ajouter/ }).click();
    await expect(dialog).toBeHidden();
    rest -= p.amountMicros;
  }
  const last = t.payments[t.payments.length - 1]!;
  await view
    .getByRole('group', { name: 'Mode de paiement' })
    .getByRole('button', { name: METHOD[last.method], exact: true })
    .click();
  if (last.method === 'cash') {
    if (last.amountMicros === rest)
      await view.getByRole('button', { name: 'Compte juste' }).click();
    else await typeKeys(view, keypad(last.amountMicros));
  }
  await view.getByRole('button', { name: VALIDATE[last.method], exact: true }).click();
}

/** One fixture ticket through the Vente screen, from the first line to « Ticket n° N validé ». */
export async function replayTicket(
  page: Page,
  t: FxTicket,
  uiNumber: number,
  codes: Map<string, string>,
  tally: Tally,
) {
  await page.clock.setSystemTime(new Date(t.validatedAt));
  for (const [i, line] of t.lines.entries()) await addLine(page, line, i + 1, codes, tally);

  if (t.held) {
    await page
      .getByTestId('ticket-panel')
      .getByRole('button', { name: 'En attente', exact: true })
      .click();
    await expect(ticketLines(page)).toHaveCount(0);
    await page.getByRole('button', { name: /^En attente \(\d+\)$/ }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^Reprendre le ticket/ })
      .click();
    await expect(ticketLines(page)).toHaveCount(t.lines.length);
  }
  for (const i of t.cancelledLineIndexes)
    await (
      await openLineActions(page, i)
    )
      .getByRole('button', { name: /^Annuler la ligne/ })
      .click();
  for (const [i, line] of t.lines.entries()) {
    if (!line.discount) continue;
    await (await openLineActions(page, i)).getByRole('button', { name: /^Remise ligne/ }).click();
    await applyDiscount(page, line.discount);
  }
  if (t.discount) {
    await page
      .getByTestId('ticket-panel')
      .getByRole('button', { name: 'Remise', exact: true })
      .click();
    await applyDiscount(page, t.discount);
  }
  await pay(page, { payments: t.payments, totalMicros: t.expected.totalMicros });
  await expect(page.getByText(new RegExp(`Ticket n° ${uiNumber} validé`))).toBeVisible();
}

/** A whole-line refund of an already validated ticket, through the Retours screen. */
export async function refundTicket(
  page: Page,
  uiNumber: number,
  ticket: FxTicket,
  refund: { lines: { lineIndex: number; quantity: number }[]; method: 'cash' | 'card' | 'cheque' },
) {
  await nav(page, 'Retours');
  await page.getByLabel('N° du ticket').fill(String(uiNumber));
  await page
    .locator('tbody tr')
    .filter({ has: page.locator('td:first-child', { hasText: new RegExp(`^${uiNumber}$`) }) })
    .click();
  const selector = page.getByRole('dialog').getByRole('region', { name: /^Retour du ticket/ });
  await expect(selector).toBeVisible();
  for (const l of refund.lines) {
    const row = selector.locator('li').nth(l.lineIndex);
    const pieces = ticket.lines[l.lineIndex]!.kind === 'unit' ? l.quantity / 1000 : 1;
    if (pieces > 1) {
      const stepper = row.getByRole('group', { name: /^Quantité à rembourser/ });
      for (let i = 0; i < pieces; i++)
        await stepper.getByRole('button', { name: 'Augmenter' }).click();
    } else await row.getByRole('checkbox').check();
  }
  // Two refund buttons (espèces, carte); cheque refunds are no longer offered (decision U1).
  const label = refund.method === 'cash' ? /^Rembourser en espèces/ : /^Rembourser par carte/;
  await selector.getByRole('button', { name: label }).click();
  await expect(page.getByText(/Retour enregistré/)).toBeVisible();
  await nav(page, 'Vente');
}
