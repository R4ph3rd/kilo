import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { createKilo, MemoryDraftStore } from '@kilo/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { downloadText } from '../../lib/download';
import { CLOCK, MANAGER, makeStore, renderApp, seedKilo } from '../../test/helpers';

vi.mock('../../lib/download', () => ({ downloadText: vi.fn() }));

const wait = { timeout: 5000 };
const csv = (name: string, text: string) => new File([text], name, { type: 'text/csv' });

const SUPPLIERS = csv('fournisseurs.csv', 'Code fournisseur;Raison sociale\nF1;Terres du Sud\n');
const PRODUCTS = csv(
  'produits.csv',
  [
    'Code article;Désignation;Unité;Prix TTC;Nom client',
    'A1;Lentilles corail;kg;6,30;Mme Durand',
    'A2;Confiture de figues;pièce;4,50;M. Petit',
  ].join('\n'),
);
const STOCK = csv('stock.csv', 'Code article;Quantité\nA1;12,5\nA2;3\n');

beforeEach(() => {
  localStorage.clear();
  vi.mocked(downloadText).mockClear();
});

async function openWizard(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: t('import.catalogue.open') }, wait));
}

const picker = (slot: string) =>
  within(screen.getByTestId(`file-${slot}`)).getByLabelText(t(`import.files.${slot}`), {
    selector: 'input',
  });

async function toReport(user: UserEvent, files: Partial<Record<string, File>>) {
  await openWizard(user);
  for (const [slot, file] of Object.entries(files)) {
    await user.upload(picker(slot), file!);
    await within(screen.getByTestId(`file-${slot}`)).findByRole('button', {
      name: t('import.files.remove', { name: file!.name }),
    });
  }
  await user.click(screen.getByRole('button', { name: t('import.next') }));
  await user.click(await screen.findByRole('button', { name: t('import.next') }));
  await user.click(await screen.findByRole('button', { name: t('import.preview.simulate') }, wait));
  await screen.findByTestId('import-defaults', {}, wait);
}

const applyButton = () => screen.getByRole('button', { name: t('import.apply') });
const confirmDefaults = (user: UserEvent) =>
  user.click(
    screen.getByLabelText(t('import.defaults.confirm', { vat: t('import.vat', { rate: '5,5' }) })),
  );

describe('catalogue import wizard', () => {
  it('is for the manager only, behind Gestion', async () => {
    renderApp(makeStore(), 'management/import' as 'management', undefined, {
      id: 'u-c',
      name: 'Awa',
      role: 'cashier',
    });
    await screen.findByRole('heading', { name: t('auth.denied.title') });
    expect(screen.queryByRole('button', { name: t('import.catalogue.open') })).toBeNull();
  });

  it('maps, simulates without writing, imports and lists what is left to complete', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    renderApp(store, 'management/import' as 'management');
    await openWizard(user);
    expect(screen.getByText(t('import.before.body'))).toBeInTheDocument();
    await user.upload(picker('suppliers'), SUPPLIERS);
    await user.upload(picker('products'), PRODUCTS);
    await user.upload(picker('stock'), STOCK);
    for (const name of ['fournisseurs.csv', 'produits.csv', 'stock.csv'])
      await screen.findByRole('button', { name: t('import.files.remove', { name }) });
    await user.click(screen.getByRole('button', { name: t('import.next') }));

    const products = within(screen.getByTestId('mapping-products'));
    const name = products.getByLabelText(
      t('import.field.required', { label: t('import.field.name') }),
    );
    expect(name).toHaveDisplayValue('Désignation');
    expect(
      products.getByText(
        t('import.mapping.samples', { values: 'Lentilles corail · Confiture de figues' }),
      ),
    ).toBeInTheDocument();
    // The customer column is never offered.
    expect(products.queryByRole('option', { name: 'Nom client' })).toBeNull();
    await user.click(screen.getByRole('button', { name: t('import.next') }));
    await user.click(
      await screen.findByRole('button', { name: t('import.preview.simulate') }, wait),
    );

    await screen.findByTestId('import-defaults', {}, wait);
    const kilo = seedKilo(store);
    expect(await kilo.queries.catalogue()).toHaveLength(0);
    expect(screen.getByText(t('import.defaults.vatApplied', { value: 'TVA 5,5 %' }))).toBeVisible();
    // A default VAT rate is never silent: nothing is imported before it is confirmed.
    expect(applyButton()).toBeDisabled();
    await user.click(screen.getByRole('button', { name: t('import.report.export') }));
    const exported = vi.mocked(downloadText).mock.calls[0]![1];
    expect(exported).toContain('produits.csv');
    expect(exported).not.toContain('Durand');
    await confirmDefaults(user);
    await user.click(applyButton());

    await screen.findByText(t('import.result.done'), {}, wait);
    const list = await kilo.queries.catalogue();
    expect(list.map((c) => c.product.name)).toEqual(['Confiture de figues', 'Lentilles corail']);
    expect(list[1]!.price?.priceTtcMicros).toBe(6_300_000);
    expect(list[1]!.stockQuantity).toBe(12_500);
    // The packaged product waits for its lot and date (invariant 9).
    expect(list[0]!.stockQuantity).toBe(0);

    await user.click(screen.getByRole('button', { name: t('import.todo.stock.open') }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText(t('import.field.lotNumber')), 'L42');
    await user.type(dialog.getByLabelText(t('import.todo.stock.date')), '31/12/2027');
    await user.click(dialog.getByRole('button', { name: t('import.todo.save') }));
    await waitFor(async () =>
      expect((await kilo.queries.catalogue())[0]!.stockQuantity).toBe(3_000),
    );

    expect(screen.getAllByText(t('import.allergens.unknown'))).toHaveLength(2);
    await user.click(screen.getAllByRole('button', { name: t('import.todo.allergens.open') })[0]!);
    const allergens = within(screen.getByRole('dialog'));
    await user.click(allergens.getByLabelText(t('import.todo.allergens.none')));
    await user.click(allergens.getByRole('button', { name: t('import.todo.save') }));
    await waitFor(async () =>
      expect(await kilo.queries.productsWithoutAllergens()).toHaveLength(1),
    );
  });

  it('explains how to export a CSV instead of reading a spreadsheet', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderApp(makeStore(), 'management/import' as 'management');
    await openWizard(user);
    await user.upload(picker('products'), new File(['PK\u0003\u0004'], 'base.xlsx'));
    expect(
      await screen.findByText(t('import.file.spreadsheet', { name: 'base.xlsx' })),
    ).toBeInTheDocument();
    expect(screen.getByText(t('import.file.spreadsheet.body'))).toHaveTextContent('zéros en tête');
    expect(screen.getByRole('button', { name: t('import.next') })).toBeDisabled();
  });

  it('resolves a conflict by hand and never links by name alone', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    const kilo = createKilo({ store, clock: CLOCK, actor: 'seed', role: 'manager' });
    const existing = await kilo.createProduct({
      name: 'Lentilles corail',
      category: 'Épicerie',
      kind: 'bulk',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
    });
    await kilo.setManualPrice(existing.id, 5_000_000);
    renderApp(store, 'management/import' as 'management');
    await toReport(user, { products: PRODUCTS });

    expect(screen.getByText(t('import.conflicts.title', { count: 1 }))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('import.conflict.open') }));
    const dialog = within(screen.getByRole('dialog'));
    const choice = dialog.getByLabelText(t('import.conflict.choice'));
    expect(dialog.getByRole('button', { name: t('import.conflict.apply') })).toBeDisabled();
    await user.selectOptions(
      choice,
      await dialog.findByRole('option', {
        name: t('import.choice.link', { name: 'Lentilles corail' }),
      }),
    );
    await user.click(dialog.getByRole('button', { name: t('import.conflict.apply') }));

    // The price change of the linked product is shown apart, before and after.
    const prices = within(await screen.findByTestId('import-price-changes', {}, wait));
    expect(await prices.findByText('5,00 €')).toBeInTheDocument();
    expect(prices.getByText('6,30 €')).toBeInTheDocument();
    await confirmDefaults(user);
    await user.click(applyButton());
    await screen.findByText(t('import.result.done'), {}, wait);
    expect(await kilo.queries.catalogue()).toHaveLength(2);
    expect((await kilo.queries.priceOf(existing.id))?.priceTtcMicros).toBe(6_300_000);
  });

  it('plans again, without writing, when the catalogue changed since the report', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    renderApp(store, 'management/import' as 'management');
    await toReport(user, { products: PRODUCTS });
    await confirmDefaults(user);
    const kilo = seedKilo(store);
    await kilo.createSupplier({ name: 'Nouveau' });
    await user.click(applyButton());
    expect(await screen.findByText(t('import.stale.title'), {}, wait)).toBeInTheDocument();
    expect(await kilo.queries.catalogue()).toHaveLength(0);
    await confirmDefaults(user);
    await user.click(applyButton());
    await screen.findByText(t('import.result.done'), {}, wait);
    expect(await kilo.queries.catalogue()).toHaveLength(2);
  });

  it('is blocked while a ticket is open', async () => {
    const user = userEvent.setup();
    const drafts = new MemoryDraftStore();
    window.location.hash = '#/management/import';
    render(<App store={makeStore()} clock={CLOCK} initialUser={MANAGER} drafts={drafts} />);
    await screen.findByRole('button', { name: t('import.catalogue.open') }, wait);
    await drafts.saveOpen({ lines: [{}] } as unknown as Parameters<typeof drafts.saveOpen>[0]);
    await openWizard(user);
    expect(await screen.findByTestId('import-ticket-open')).toBeInTheDocument();
    await user.upload(picker('products'), PRODUCTS);
    await screen.findByRole('button', {
      name: t('import.files.remove', { name: 'produits.csv' }),
    });
    expect(screen.getByRole('button', { name: t('import.next') })).toBeDisabled();
  });
});
