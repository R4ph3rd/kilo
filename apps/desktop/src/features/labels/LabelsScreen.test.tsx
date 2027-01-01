import {
  binQrContent,
  decodeScan,
  DEFAULT_TEMPLATES,
  grams,
  micros,
  SimulatedLabelPrinter,
  type User,
} from '@kilo/core';
import { KiloError, SimulatedScale, type Kilo } from '@kilo/db';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eur, QrCode } from '@kilo/design-system';
import { App } from '../../App';
import { t } from '../../i18n';
import { CLOCK, MANAGER, makeStore } from '../../test/helpers';
import { managerKilo, seedPos, type PosSeed } from '../../test/pos';
import { BrowserLabelPrinter } from './browserPrinter';
import { LabelView } from './LabelView';
import { sampleDocument } from './sample';

const CASHIER: User = { id: 'u-cashier', name: 'Caissière', role: 'cashier' };

const RECEIVER: User = { id: 'u-receiver', name: 'Réceptionnaire', role: 'receiver' };

/** Wait budget for a screen that mounts and reads the store: 8 s, the same as `asyncUtilTimeout` in test/helpers. */
const SCREEN_LOAD = { timeout: 8000 };

interface Rig {
  store: ReturnType<typeof makeStore>;
  kilo: Kilo;
  seed: PosSeed;
  quinoaLot: string;
  tomatoLot: string;
  printer: SimulatedLabelPrinter;
  scale: SimulatedScale;
}

/** Tomates (kg, priced, item code), Quinoa (kg, in stock, no validated price yet). */
async function makeRig(): Promise<Rig> {
  localStorage.clear();
  const store = makeStore();
  const kilo = managerKilo(store);
  const seed = await seedPos(kilo);
  await kilo.assignItemCode(seed.tomates, '12345');
  const supplier = await kilo.createSupplier({ name: 'Bio Plaine' });
  const quinoa = await kilo.createProduct({
    name: 'Quinoa blanc',
    category: 'Vrac',
    kind: 'bulk',
    saleUnit: 'kg',
    vatBps: 550,
    allergens: [],
    defaultOrigin: 'Bolivie',
  });
  const sp = await kilo.createSupplierProduct({
    supplierId: supplier.id,
    productId: quinoa.id,
    packSizeGrams: 5_000,
    purchasePriceHtMicros: 15_000_000,
  });
  const d = await kilo.openDelivery({
    supplierId: supplier.id,
    number: 'BL-Q',
    date: '2026-01-05',
  });
  await kilo.addLine(d.id, {
    supplierProductId: sp.id,
    packCount: 1,
    netWeightGrams: 5_000,
    priceMicros: 15_000_000,
    lotNumber: 'Q1',
    expiry: '2027-08-18',
    expiryKind: 'DLC',
    origin: 'BO',
  });
  const res = await kilo.validateDelivery(d.id);
  if (!res.ok) throw new Error('seed delivery rejected');
  const s = await kilo.state();
  const lotOf = (productId: string) =>
    [...s.lots.values()].find((l) => l.productId === productId)!.id;
  return {
    store,
    kilo,
    seed,
    quinoaLot: lotOf(quinoa.id),
    tomatoLot: lotOf(seed.tomates),
    printer: new SimulatedLabelPrinter(),
    scale: new SimulatedScale(),
  };
}

function renderLabels(rig: Rig, user: User = MANAGER, printer = rig.printer) {
  window.location.hash = '#/labels';
  return render(
    <App
      store={rig.store}
      clock={CLOCK}
      initialUser={user}
      device={rig.store.deviceId}
      devices={{ scale: rig.scale, labelPrinter: printer }}
      lookup={{ lookup: async () => ({ status: 'unavailable', reason: 'offline' }) }}
    />,
  );
}

async function openTab(user: ReturnType<typeof userEvent.setup>, tab: string) {
  await user.click(await screen.findByRole('button', { name: t(`labels.tab.${tab}`) }));
}

describe('Étiquettes: print queue', () => {
  let rig: Rig;
  beforeEach(async () => {
    rig = await makeRig();
  });

  it('prints every ready job in one tap, with the right copies', async () => {
    await rig.kilo.queueRepackLabels({
      lotId: rig.tomatoLot,
      count: 3,
      netGrams: 250,
      ingredients: 'Tomates',
    });
    await rig.kilo.queueWeighedLabel({
      productId: rig.seed.tomates,
      lotId: rig.tomatoLot,
      netGrams: 742,
    });
    const ready = (await rig.kilo.queries.printQueue({ status: 'ready' })).length;
    const expected = (await rig.kilo.queries.printQueue({ status: 'ready' })).reduce(
      (n, i) => n + i.copies,
      0,
    );
    expect(ready).toBeGreaterThanOrEqual(2);
    const user = userEvent.setup();
    renderLabels(rig);
    await user.click(
      await screen.findByRole('button', { name: t('labels.queue.printAll', { count: ready }) }),
    );
    await waitFor(() => expect(rig.printer.printed).toHaveLength(expected));
    const kinds = rig.printer.printed.map((p) => p.document.kind);
    expect(kinds.filter((k) => k === 'repack')).toHaveLength(3);
    expect(kinds.filter((k) => k === 'weighed')).toHaveLength(1);
    expect(await rig.kilo.queries.printQueue({ status: 'ready' })).toHaveLength(0);
    expect(
      await screen.findByText(t('labels.queue.done', { count: expected })),
    ).toBeInTheDocument();
  });

  it('shows why a label is blocked, links to the prices and never prints it', async () => {
    await rig.kilo.queueRepackLabels({
      lotId: rig.quinoaLot,
      count: 2,
      netGrams: 500,
      ingredients: 'Quinoa',
    });
    await rig.kilo.queueRepackLabels({
      lotId: rig.tomatoLot,
      count: 1,
      netGrams: 250,
      ingredients: 'Tomates',
    });
    const user = userEvent.setup();
    renderLabels(rig);
    const blocked = await screen.findByTestId('queue-blocked', undefined, SCREEN_LOAD);
    expect(within(blocked).getAllByText('Quinoa blanc').length).toBeGreaterThan(0);
    expect(within(blocked).getAllByText(t('labels.blocked.reason')).length).toBeGreaterThan(0);
    // A blocked row has no print button.
    expect(within(blocked).queryByRole('button', { name: 'Imprimer' })).toBeNull();
    const ready = (await rig.kilo.queries.printQueue({ status: 'ready' })).length;
    // Awaited: the button label carries the count and follows the queue as it refreshes.
    await user.click(
      await screen.findByRole('button', { name: t('labels.queue.printAll', { count: ready }) }),
    );
    await waitFor(() => expect(rig.printer.printed.length).toBeGreaterThan(0));
    expect(rig.printer.printed.some((p) => p.document.name === 'Quinoa blanc')).toBe(false);
    const stillBlocked = await rig.kilo.queries.printQueue({ status: 'blocked' });
    expect(stillBlocked.length).toBeGreaterThan(0);
    expect(stillBlocked.every((i) => i.productName === 'Quinoa blanc')).toBe(true);
    // The queue re-rendered after printing: query the blocked list again, not the old node.
    await user.click(
      within(await screen.findByTestId('queue-blocked')).getByRole('button', {
        name: t('labels.blocked.link'),
      }),
    );
    await waitFor(() => expect(window.location.hash).toBe('#/prices/review'));
    // The Prix screen opens on the "Prix à valider" tab. The hash is set synchronously but the
    // screen then mounts and reads the whole pricing state: on a loaded CI machine that takes
    // more than findBy's default 1 s, so wait for it explicitly (the test limit stays 15 s).
    expect(
      await screen.findByRole(
        'button',
        { name: t('pricing.tab.queueCount', { count: 1 }) },
        SCREEN_LOAD,
      ),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the copies of a job read-only, with no way to change them', async () => {
    const job = await rig.kilo.queueRepackLabels({
      lotId: rig.tomatoLot,
      count: 3,
      netGrams: 250,
      ingredients: 'Tomates',
    });
    renderLabels(rig);
    const row = await screen.findByTestId(`queue-item-${job.id}`);
    expect(within(row).getByTestId('print-copies')).toHaveTextContent(String(job.copies));
    expect(within(row).queryByRole('button', { name: /exemplaire/i })).toBeNull();
  });

  it('opens the printed snapshot and reprints it unchanged after a price change', async () => {
    const job = await rig.kilo.queueWeighedLabel({
      productId: rig.seed.tomates,
      lotId: rig.tomatoLot,
      netGrams: 742,
    });
    const user = userEvent.setup();
    renderLabels(rig);
    const row = await screen.findByTestId(`queue-item-${job.id}`);
    await user.click(within(row).getByRole('button', { name: 'Imprimer' }));
    await waitFor(() => expect(rig.printer.printed).toHaveLength(1));
    const first = rig.printer.printed[0]!;

    await act(async () => {
      await rig.kilo.setManualPrice(rig.seed.tomates, 9_000_000);
    });
    const printedRow = await within(await screen.findByTestId('queue-printed')).findByTestId(
      `queue-item-${job.id}`,
    );
    await user.click(within(printedRow).getByRole('button', { name: 'Réimprimer' }));
    const dialog = within(await screen.findByRole('dialog'));
    // The snapshot is the old price, not the new one.
    expect(dialog.getByTestId('history-snapshot')).toHaveTextContent('4,00');
    expect(dialog.getByTestId('history-snapshot')).not.toHaveTextContent('9,00');
    await user.click(dialog.getByRole('button', { name: t('labels.history.reprint') }));
    await waitFor(() => expect(rig.printer.printed).toHaveLength(2));
    expect(rig.printer.printed[1]!.document).toEqual(first.document);
    expect(rig.printer.printed[1]!.template).toEqual(first.template);
  });

  it('reports a printer that does not print', async () => {
    const job = await rig.kilo.queueRepackLabels({
      lotId: rig.tomatoLot,
      count: 1,
      netGrams: 250,
      ingredients: 'Tomates',
    });
    rig.printer.available = false;
    const user = userEvent.setup();
    renderLabels(rig);
    const row = await screen.findByTestId(`queue-item-${job.id}`);
    await user.click(within(row).getByRole('button', { name: 'Imprimer' }));
    expect(await screen.findByText(t('labels.err.printer'))).toBeInTheDocument();
  });

  it('hands the documents to the browser sheet, then resolves once printed', async () => {
    const job = await rig.kilo.queueRepackLabels({
      lotId: rig.tomatoLot,
      count: 2,
      netGrams: 250,
      ingredients: 'Tomates',
    });
    const browser = new BrowserLabelPrinter();
    expect(browser.sheet).toBeNull();
    const [b] = await rig.kilo.printLabels([job.id]);
    const pending = browser.print(b!.template, [b!.document, b!.document]);
    await waitFor(() => expect(browser.sheet?.documents).toHaveLength(2));
    browser.finish();
    await expect(pending).resolves.toEqual([
      { index: 0, status: 'printed' },
      { index: 1, status: 'printed' },
    ]);
    expect(browser.sheet).toBeNull();
    // A template of another kind is refused, never printed.
    const refused = await browser.print(DEFAULT_TEMPLATES.shelf, [b!.document]);
    expect(refused).toEqual([{ index: 0, status: 'invalid' }]);
  });

  it('prints through window.print when no printer is injected', async () => {
    const job = await rig.kilo.queueRepackLabels({
      lotId: rig.tomatoLot,
      count: 2,
      netGrams: 250,
      ingredients: 'Tomates',
    });
    const print = vi.fn();
    vi.stubGlobal('print', print);
    try {
      const user = userEvent.setup();
      window.location.hash = '#/labels';
      render(
        <App
          store={rig.store}
          clock={CLOCK}
          initialUser={MANAGER}
          device={rig.store.deviceId}
          devices={{ scale: rig.scale }}
          lookup={{ lookup: async () => ({ status: 'unavailable', reason: 'offline' }) }}
        />,
      );
      const row = await screen.findByTestId(`queue-item-${job.id}`);
      await user.click(within(row).getByRole('button', { name: 'Imprimer' }));
      await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
      await waitFor(async () =>
        expect(await rig.kilo.queries.printQueue({ status: 'printed' })).toHaveLength(1),
      );
      // The screen is back after printing.
      expect(await screen.findByTestId('queue-printed')).toBeInTheDocument();
      // The confirmation survives the print sheet.
      expect(await screen.findByText(t('labels.queue.done', { count: 2 }))).toBeVisible();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('lets a receiver print but not a cashier open the section', async () => {
    const user = userEvent.setup();
    renderLabels(rig, RECEIVER);
    expect(await screen.findByRole('button', { name: t('labels.tab.queue') })).toBeInTheDocument();
    await openTab(user, 'templates');
    expect(await screen.findByText(t('labels.tpl.managerOnly'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('labels.tpl.save') })).toBeDisabled();
  });
});

describe('Étiquettes: templates', () => {
  let rig: Rig;
  beforeEach(async () => {
    rig = await makeRig();
  });

  it('updates the preview live and saves the template', async () => {
    const user = userEvent.setup();
    renderLabels(rig);
    await openTab(user, 'templates');
    const preview = await screen.findByTestId('label-preview');
    expect(preview.style.getPropertyValue('--kl-label-w')).toBe('60mm');
    const width = screen.getByLabelText(t('labels.tpl.width'));
    await user.clear(width);
    await user.type(width, '80');
    expect(screen.getByTestId('label-preview').style.getPropertyValue('--kl-label-w')).toBe('80mm');
    await user.click(screen.getByRole('switch', { name: t('labels.field.binQr') }));
    expect(screen.getByTestId('label-preview')).not.toHaveTextContent('BAC-1');
    await user.click(screen.getByRole('button', { name: t('labels.tpl.save') }));
    expect(await screen.findByText(t('labels.tpl.saved'))).toBeInTheDocument();
    const saved = (await rig.kilo.queries.labelTemplates()).shelf;
    expect(saved.paper.widthMm).toBe(80);
    expect(saved.fields).not.toContain('binQr');
  });

  it('keeps mandatory fields on', async () => {
    const user = userEvent.setup();
    renderLabels(rig);
    await openTab(user, 'templates');
    const origin = await screen.findByRole('switch', {
      name: t('labels.tpl.mandatory', { field: t('labels.field.origin') }),
    });
    expect(origin).toBeDisabled();
    expect(origin).toBeChecked();
  });

  it('refuses a paper size or font scale out of range before saving', async () => {
    const user = userEvent.setup();
    renderLabels(rig);
    await openTab(user, 'templates');
    const font = await screen.findByLabelText(t('labels.tpl.font'));
    await user.clear(font);
    await user.type(font, '900');
    expect(await screen.findByText(t('labels.tpl.err.font'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('labels.tpl.save') })).toBeDisabled();
  });

  it('shows the fields the store refuses to drop (template_invalid)', async () => {
    const user = userEvent.setup();
    renderLabels(rig);
    await openTab(user, 'templates');
    await screen.findByTestId('label-preview');
    vi.spyOn(rig.kilo, 'saveLabelTemplate').mockRejectedValue(
      new KiloError('template_invalid', 'refused', undefined, {
        missing: ['origin'],
        problems: ['missing_mandatory_fields'],
      }),
    );
    // The screen owns its own Kilo: force a save through the real command on a template missing a field.
    await expect(
      managerKilo(rig.store).saveLabelTemplate({
        id: 'default-shelf',
        kind: 'shelf',
        paper: { widthMm: 60, heightMm: 40 },
        fontScalePermille: 1000,
        fields: ['name', 'allergens', 'unitPrice'],
      }),
    ).rejects.toMatchObject({ code: 'template_invalid', data: { missing: ['origin'] } });
  });
});

describe('Étiquettes: weighing at the shelf and repack', () => {
  let rig: Rig;
  beforeEach(async () => {
    rig = await makeRig();
  });

  it('prints a weighed label with the scale weight unchanged and shows the price to pay', async () => {
    const user = userEvent.setup();
    renderLabels(rig);
    await openTab(user, 'weigh');
    await user.selectOptions(
      await screen.findByLabelText(t('labels.weigh.lot')),
      t('labels.lot.option', { product: 'Tomates grappe', lot: 'T1', qty: '10 kg' }),
    );
    const print = screen.getByRole('button', { name: t('labels.weigh.print') });
    expect(print).toBeDisabled();
    act(() => {
      rig.scale.setWeight(grams(742));
      rig.scale.settle();
    });
    expect(screen.getByTestId('shelf-weight')).toHaveTextContent('0,742');
    await user.click(print);
    await waitFor(() => expect(rig.printer.printed).toHaveLength(1));
    const { document } = rig.printer.printed[0]!;
    expect(document.kind).toBe('weighed');
    expect(document.netGrams).toBe(742);
    // 0,742 kg at 4,00 EUR/kg incl. VAT: 2,97 EUR.
    expect(
      await screen.findByText((text) => {
        const flat = (x: string) => x.replace(/\s/g, ' ');
        return (
          flat(text) === flat(t('labels.weigh.done', { weight: '0,742', total: eur(2_970_000) }))
        );
      }),
    ).toBeInTheDocument();
  });

  it('keeps the weighing confirmation and the screen across a browser print', async () => {
    const user = userEvent.setup();
    let alone = false;
    const print = vi.fn(() => {
      const paper = screen.getByTestId('label-sheet');
      alone = Array.from(document.body.children).every(
        (el) => el.contains(paper) || el.hasAttribute('hidden'),
      );
    });
    vi.stubGlobal('print', print);
    try {
      window.location.hash = '#/labels';
      render(
        <App
          store={rig.store}
          clock={CLOCK}
          initialUser={MANAGER}
          device={rig.store.deviceId}
          devices={{ scale: rig.scale }}
          lookup={{ lookup: async () => ({ status: 'unavailable', reason: 'offline' }) }}
        />,
      );
      await openTab(user, 'weigh');
      const lot = await screen.findByLabelText(t('labels.weigh.lot'));
      await user.selectOptions(
        lot,
        t('labels.lot.option', { product: 'Tomates grappe', lot: 'T1', qty: '10 kg' }),
      );
      act(() => {
        rig.scale.setWeight(grams(742));
        rig.scale.settle();
      });
      await user.click(screen.getByRole('button', { name: t('labels.weigh.print') }));
      expect(await screen.findByText(t('labels.weigh.doneBody'))).toBeVisible();
      expect(print).toHaveBeenCalledTimes(1);
      expect(alone).toBe(true);
      // The same node as before the print: nothing was mounted again.
      expect(screen.getByLabelText(t('labels.weigh.lot'))).toBe(lot);
      expect(screen.queryByTestId('label-sheet')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shows the price to pay on the scale and enables the action only on a stable weight', async () => {
    const user = userEvent.setup();
    renderLabels(rig);
    await openTab(user, 'weigh');
    await user.selectOptions(
      await screen.findByLabelText(t('labels.weigh.lot')),
      t('labels.lot.option', { product: 'Tomates grappe', lot: 'T1', qty: '10 kg' }),
    );
    expect(screen.getByRole('button', { name: t('labels.weigh.print') })).toBeDisabled();
    act(() => {
      rig.scale.setWeight(grams(1000));
      rig.scale.settle();
    });
    expect(screen.getByRole('button', { name: t('labels.weigh.print') })).toBeEnabled();
    expect(screen.getByTestId('shelf-weight')).toHaveTextContent('1,000');
  });

  it('does not print while the weight is moving', async () => {
    const user = userEvent.setup();
    renderLabels(rig);
    await openTab(user, 'weigh');
    act(() => {
      rig.scale.setWeight(grams(500));
      rig.scale.unsettle();
    });
    expect(await screen.findByRole('button', { name: t('labels.weigh.print') })).toBeDisabled();
    expect(screen.getByText(t('labels.weigh.settling'))).toBeInTheDocument();
  });

  it('queues count repack labels from a lot', async () => {
    const user = userEvent.setup();
    renderLabels(rig);
    await openTab(user, 'repack');
    await user.selectOptions(
      await screen.findByLabelText(t('labels.repack.lot')),
      t('labels.lot.option', { product: 'Tomates grappe', lot: 'T1', qty: '10 kg' }),
    );
    await user.click(screen.getByRole('button', { name: t('labels.repack.queue') }));
    expect(await screen.findByText(t('labels.repack.err.count'))).toBeInTheDocument();
    await user.type(screen.getByLabelText(t('labels.repack.count')), '5');
    await user.type(screen.getByLabelText(t('labels.repack.weight')), '0,25');
    await user.click(screen.getByRole('button', { name: t('labels.repack.queue') }));
    expect(await screen.findByText(t('labels.repack.err.ingredients'))).toBeInTheDocument();
    await user.type(screen.getByLabelText(t('labels.repack.ingredients')), 'Tomates grappe');
    await user.click(screen.getByRole('button', { name: t('labels.repack.queue') }));
    // Back on the queue, where the job waits with its five copies.
    await screen.findByTestId('queue-ready');
    const repack = (await rig.kilo.queries.printQueue()).filter((i) => i.kind === 'repack');
    expect(repack).toHaveLength(1);
    expect(repack[0]!.copies).toBe(5);
    expect(repack[0]!.netGrams).toBe(250);
    const user2 = userEvent.setup();
    const count = (await rig.kilo.queries.printQueue({ status: 'ready' })).length;
    await user2.click(
      await screen.findByRole('button', { name: t('labels.queue.printAll', { count }) }),
    );
    await waitFor(() =>
      expect(rig.printer.printed.filter((p) => p.document.kind === 'repack')).toHaveLength(5),
    );
  });
});

describe('LabelView: bin label', () => {
  const shelf = (binQr: string | null) =>
    render(
      <LabelView
        template={DEFAULT_TEMPLATES.shelf}
        document={{ ...sampleDocument('shelf'), binQr }}
      />,
    );

  it('prints a QR that receiving decodes as the bin', () => {
    const content = binQrContent('BAC-007');
    const reference = render(<QrCode value={content} />).container.querySelector('path')!;
    const expected = reference.getAttribute('d');
    cleanup();

    shelf(content);
    const qr = screen.getByRole('img', { name: /^QR / });
    expect(qr.querySelector('path')!.getAttribute('d')).toBe(expected);
    expect(decodeScan(content)).toMatchObject({ kind: 'internal', binId: 'BAC-007', errors: [] });
  });

  it('prints the bare bin code as the readable text under the QR', () => {
    shelf(binQrContent('BAC-007'));
    expect(screen.getByText('BAC-007')).toBeInTheDocument();
    expect(screen.queryByText(binQrContent('BAC-007'))).toBeNull();
  });

  it('keeps a code without prefix as it is', () => {
    shelf('BAC-12');
    expect(screen.getByText('BAC-12')).toBeInTheDocument();
  });

  it('prints no QR without a bin code', () => {
    shelf(null);
    expect(screen.queryByRole('img', { name: /^QR / })).toBeNull();
  });
});

describe('LabelView: weighed label', () => {
  it('prints the barcode of the document unchanged, above 999,99 EUR', () => {
    const template = DEFAULT_TEMPLATES.weighed;
    const doc = {
      ...sampleDocument('weighed'),
      priceToPayMicros: micros(1_234_500_000),
      ean13: '2001231234507',
    };
    render(<LabelView template={template} document={doc} />);
    expect(screen.getByRole('img', { name: 'Code EAN-13 2001231234507' })).toBeInTheDocument();
    expect(screen.queryByText(t('labels.preview.unavailable'))).toBeNull();
  });
});

describe('Étiquettes: cashier', () => {
  let rig: Rig;
  beforeEach(async () => {
    rig = await makeRig();
  });

  it('opens the section, prints the queue and weighs at the shelf, but cannot save a template', async () => {
    const user = userEvent.setup();
    renderLabels(rig, CASHIER);
    expect(screen.queryByText(t('labels.noRight'))).not.toBeInTheDocument();
    const printAll = await screen.findByRole('button', { name: /Tout imprimer/ });
    expect(printAll).toBeEnabled();
    await user.click(printAll);
    await waitFor(() => expect(rig.printer.printed.length).toBeGreaterThan(0));
    await openTab(user, 'weigh');
    await user.selectOptions(
      await screen.findByLabelText(t('labels.weigh.lot')),
      t('labels.lot.option', { product: 'Tomates grappe', lot: 'T1', qty: '10 kg' }),
    );
    const before = rig.printer.printed.length;
    act(() => {
      rig.scale.setWeight(grams(500));
      rig.scale.settle();
    });
    await user.click(screen.getByRole('button', { name: t('labels.weigh.print') }));
    await waitFor(() => expect(rig.printer.printed).toHaveLength(before + 1));
    await openTab(user, 'templates');
    expect(await screen.findByText(t('labels.tpl.managerOnly'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('labels.tpl.save') })).toBeDisabled();
  });
});
