import { expect, test } from '@playwright/test';
import { setStoreName, signInAsManager, SYNC_ORIGIN } from './helpers';
import { events, ticketLines, type StoredEvent } from './register';

/**
 * K-PLT-164: data that needs a newer version arrives while a ticket is open. The top bar says so
 * and no tile moves (invariant 7); the other screens keep the banner.
 */
type CatalogueHook = Window & {
  __kiloTest?: {
    kilo: {
      createProduct(p: Record<string, unknown>): Promise<{ id: string }>;
      setManualPrice(id: string, micros: number): Promise<unknown>;
    } | null;
  };
};

test('till: the update state arriving during an open ticket moves no tile', async ({ page }) => {
  // No press or dialog animation: the boxes compared below are the layout's own.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.goto('/?sim=1#/reception');
  await signInAsManager(page);
  await setStoreName(page);
  await page.waitForFunction(() => !!(window as CatalogueHook).__kiloTest?.kilo);
  await page.evaluate(async () => {
    const kilo = (window as CatalogueHook).__kiloTest!.kilo!;
    for (const name of ['Pommes', 'Poires', 'Noix']) {
      const product = await kilo.createProduct({
        name,
        category: 'Fruits',
        kind: 'packaged',
        saleUnit: 'piece',
        vatBps: 550,
        allergens: [],
      });
      await kilo.setManualPrice(product.id, 2_000_000);
    }
  });

  // From now on the server holds one event this version does not know.
  const known: StoredEvent = (await events(page))[0]!;
  let newer = false;
  await page.context().route(`${SYNC_ORIGIN}/**`, async (route) => {
    const req = route.request();
    if (!newer || req.method() !== 'GET') return route.fallback();
    const after = Number(new URL(req.url()).searchParams.get('after') ?? 0);
    const unknown = {
      ...known,
      id: '00000000-0000-4000-8000-000000000001',
      deviceId: 'register-newer',
      seq: 1,
      type: 'loyalty.granted',
    };
    return route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify({ events: [unknown], cursor: after + 1, more: false }),
    });
  });

  const tiles = page.getByTestId(/^tile-/);
  await tiles.first().click();
  // Nothing was received: the sale of a product out of stock is confirmed.
  await page.getByRole('dialog').getByRole('button', { name: 'Vendre', exact: true }).click();
  await expect(ticketLines(page)).toHaveCount(1);
  await expect(tiles).toHaveCount(3);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // The focus left by the dialog is taken off the tiles.
  await page.mouse.move(0, 0);
  const layout = () =>
    tiles.evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return [el.getAttribute('data-testid'), r.x, r.y, r.width, r.height];
      }),
    );
  const before = await layout();

  newer = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByRole('banner').getByText('Mise à jour nécessaire')).toBeVisible();
  await expect(page.getByTestId('needs-update')).toHaveCount(0);
  expect(await layout()).toEqual(before);
  await expect(ticketLines(page)).toHaveCount(1);

  await page.getByRole('navigation').getByRole('button', { name: 'Réception' }).click();
  await expect(page.getByTestId('needs-update')).toBeVisible();
});
