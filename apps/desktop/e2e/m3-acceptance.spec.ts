import { expect, test, type Page } from '@playwright/test';
import {
  createSupplier,
  openDelivery,
  packagedEan13,
  receive,
  scan,
  signInAsManager,
} from './helpers';

// M3 acceptance (docs/plans/m3-pricing-labels.md, K-PRC-007): pricing from a parcel, delivery cost
// proposals, the print queue with its frozen snapshots, blocked labels and the floor. Everything is
// driven through the screens; only window.print is stubbed so the browser label printer can finish.

const nav = (page: Page, name: string) =>
  // The Prix entry may carry the count of prices to validate before or after its label.
  page
    .getByRole('navigation')
    .getByRole('button', { name: new RegExp(`^\\d*\\s*${name}\\s*\\d*$`) })
    .click();

type PrintWindow = Window & { __printed?: number };
const printed = (page: Page) => page.evaluate(() => (window as PrintWindow).__printed ?? 0);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => {
      const w = window as PrintWindow;
      w.__printed = (w.__printed ?? 0) + 1;
    };
  });
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.goto('/?sim=1#/reception');
  await signInAsManager(page);
  await createSupplier(page);
});

/** A delivery of the packaged parcel at the given pack price ("10,00" on a first delivery). */
async function deliver(page: Page, number: string, price?: string) {
  await nav(page, 'Réception');
  await openDelivery(page, number);
  if (price === undefined) {
    await receive(page, packagedEan13);
  } else {
    await scan(page, packagedEan13.raw_code);
    const editor = page.getByTestId('line-editor');
    await expect(editor).toBeVisible();
    await editor.getByLabel('Prix du colis HT').fill(price);
    await editor.getByLabel('N° de lot').fill(`LOT-${number}`);
    await editor.getByLabel('DLC / DDM').fill('31/12/2027');
    await editor.getByRole('button', { name: 'Confirmer la ligne' }).click();
    await expect(editor).toBeHidden();
  }
  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText(/lots? créés?/)).toBeVisible();
}

const queueTab = (page: Page) =>
  page.getByRole('button', { name: /^Prix à valider/, exact: false }).first();

async function openReviewQueue(page: Page) {
  await nav(page, 'Prix');
  await queueTab(page).click();
}

test('M3 (a): a price from a parcel in four user steps, under 10 s', async ({ page }) => {
  await deliver(page, 'BL-M3-A');
  await nav(page, 'Prix');
  await page.getByRole('button', { name: 'Calculateur' }).click();
  await expect(
    page.getByRole('heading', { name: 'Calculer un prix depuis un colis' }),
  ).toBeVisible();

  const started = Date.now();
  // Step 1: choose the product. Step 2: the parcel price. Step 3: the net quantity (pieces).
  await page.getByLabel('Produit', { exact: true }).selectOption({ index: 0 });
  await page.getByLabel('Prix du colis HT').fill('24,00');
  await page.getByLabel(/^Quantité nette/).fill('12');
  const breakdown = page.getByTestId('price-breakdown');
  await expect(breakdown).toBeVisible();
  // Step 4: validate.
  await page.getByRole('button', { name: /^Valider ce prix/ }).click();
  await expect(page.getByText(/Prix de .* validé/)).toBeVisible();
  const elapsed = Date.now() - started;
  console.log(`M3 acceptance (a): 4 user steps in ${elapsed} ms (budget 10000)`);
  expect(elapsed).toBeLessThan(10_000);
});

test('M3 (b): a cost rise proposes a price, the manager accepts, the label prints and stays frozen', async ({
  page,
}) => {
  // First delivery: no price yet, so a proposal. The manager accepts it.
  await deliver(page, 'BL-M3-B1');
  await openReviewQueue(page);
  await page.getByRole('button', { name: 'Accepter' }).first().click();
  await expect(page.getByText('Aucun prix à valider')).toBeVisible();

  // Second delivery: the pack price rises by 20 percent, above the 3 percent threshold.
  await deliver(page, 'BL-M3-B2', '12,00');
  await nav(page, 'Prix');
  await expect(page.getByRole('button', { name: /^Prix à valider \(1\)/ })).toBeVisible();
  await queueTab(page).click();
  const card = page.locator('[data-testid^="review-"]');
  await expect(card).toHaveCount(1);
  const costText = await card.innerText();
  expect(costText).toMatch(/\+\s?\d/);
  await card.getByRole('button', { name: 'Accepter' }).click();
  await expect(page.getByText('Aucun prix à valider')).toBeVisible();

  // The labels of both deliveries wait in the single print queue; "Tout imprimer" prints them.
  await nav(page, 'Étiquettes');
  const ready = page.getByTestId('queue-ready');
  await expect(ready.locator('[data-testid^="queue-item-"]').first()).toBeVisible();
  const before = await printed(page);
  await page.getByRole('button', { name: /^Tout imprimer/ }).click();
  // The shell shows the paper alone while the browser prints, then comes back with the queue.
  const done = page.getByTestId('queue-printed');
  await expect(done.locator('[data-testid^="queue-item-"]').first()).toBeVisible();
  expect(await printed(page)).toBeGreaterThan(before);
  await expect(page.getByText(/étiquette\(s\) envoyée\(s\)/)).toBeVisible();

  // The snapshot of the printed label, as printed.
  await done.getByRole('button', { name: 'Réimprimer' }).first().click();
  const snapshot = page.getByTestId('history-snapshot');
  await expect(snapshot).toBeVisible();
  const frozen = await snapshot.getByText(/Prix figé à l’impression/).innerText();
  const frozenPrice = /: ([\d\s  ]+,\d\d)/.exec(frozen)![1]!;
  await page.getByRole('button', { name: 'Fermer', exact: true }).click();

  // A later price change (calculator) does not rewrite what was printed.
  await nav(page, 'Prix');
  await page.getByRole('button', { name: 'Calculateur' }).click();
  await page.getByLabel('Prix du colis HT').fill('40,00');
  await page.getByLabel(/^Quantité nette/).fill('10');
  await page.getByRole('button', { name: /^Valider ce prix/ }).click();
  const toast = await page.getByText(/Prix de .* validé/).innerText();
  expect(toast).not.toContain(frozenPrice);

  await nav(page, 'Étiquettes');
  await page
    .getByTestId('queue-printed')
    .getByRole('button', { name: 'Réimprimer' })
    .first()
    .click();
  await expect(page.getByTestId('history-snapshot')).toContainText(frozenPrice);
  await expect(page.getByTestId('history-label')).toContainText(frozenPrice);
});

test('M3 (c): a new product queues a blocked label, printable once its price is validated', async ({
  page,
}) => {
  await deliver(page, 'BL-M3-C');
  await nav(page, 'Étiquettes');
  const blocked = page.getByTestId('queue-blocked');
  await expect(blocked).toBeVisible();
  await expect(blocked.getByText('Prix à valider').first()).toBeVisible();
  await expect(blocked.getByRole('button', { name: /^Imprimer|Réimprimer/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Tout imprimer \(0\)/ })).toBeDisabled();

  // The link leads to the "Prix à valider" tab, where the manager validates the price.
  await page.getByRole('button', { name: 'Valider les prix' }).click();
  // The link opens the "Prix à valider" tab itself (no second tap).
  await expect(queueTab(page)).toHaveAttribute('aria-pressed', 'true');
  const card = page.locator('[data-testid^="review-"]');
  await expect(card).toHaveCount(1);
  const proposed = /Proposé\s*:?\s*(\d+,\d\d)/.exec(await card.innerText())![1]!;
  await card.getByRole('button', { name: 'Accepter' }).click();
  await expect(page.getByText('Aucun prix à valider')).toBeVisible();

  await nav(page, 'Étiquettes');
  await expect(page.getByTestId('queue-blocked')).toHaveCount(0);
  const ready = page.getByTestId('queue-ready');
  await expect(ready.locator('[data-testid^="queue-item-"]')).toHaveCount(1);
  const before = await printed(page);
  await ready.getByRole('button', { name: 'Imprimer' }).click();
  await expect(page.getByTestId('queue-printed')).toBeVisible();
  expect(await printed(page)).toBeGreaterThan(before);

  // The printed label carries the validated price.
  await page.getByTestId('queue-printed').getByRole('button', { name: 'Réimprimer' }).click();
  await expect(page.getByTestId('history-snapshot')).toContainText(proposed);
  await expect(page.getByTestId('history-label')).toContainText(proposed);
});

test('M3 (d): a price under the floor is refused and the minimum price is shown', async ({
  page,
}) => {
  await deliver(page, 'BL-M3-D');
  await openReviewQueue(page);
  const card = page.locator('[data-testid^="review-"]');
  await card.getByRole('button', { name: 'Ajuster' }).click();
  await card.getByLabel('Nouveau prix').fill('0,10');
  await card.getByRole('button', { name: 'Appliquer' }).click();
  await expect(card.getByText(/Prix minimal : /)).toBeVisible();
  // Nothing was applied: the proposal is still waiting.
  await expect(page.locator('[data-testid^="review-"]')).toHaveCount(1);
  await expect(page.getByText(/Prix de .* validé/)).toHaveCount(0);
});
