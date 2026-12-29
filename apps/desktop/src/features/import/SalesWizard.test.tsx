import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { createKilo } from '@kilo/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { downloadText } from '../../lib/download';
import { CLOCK, makeStore, renderApp } from '../../test/helpers';

vi.mock('../../lib/download', () => ({ downloadText: vi.fn() }));

const wait = { timeout: 5000 };
const file = (name: string, rows: string[]) =>
  new File(
    [['Date;Code article;Désignation;Quantité;Montant TTC;Vendeur', ...rows].join('\n')],
    name,
    { type: 'text/csv' },
  );

const MARCH = file('mars.csv', [
  '03/03/2025 10:15;A1;Lentilles corail;1,5;9,45;Sophie',
  '04/03/2025 11:00;Z9;Pain au levain;1;4,00;Sophie',
  '05/03/2025 11:00;A1;Lentilles corail;abc;3,00;Sophie',
]);
const APRIL = file('avril.csv', ['02/04/2025 09:00;A1;Lentilles corail;1;6,30;Sophie']);

beforeEach(() => {
  localStorage.clear();
  vi.mocked(downloadText).mockClear();
});

async function toReport(user: UserEvent, files: File[]) {
  await user.click(await screen.findByRole('button', { name: t('import.sales.open') }, wait));
  await user.upload(screen.getByLabelText(t('import.files.sales'), { selector: 'input' }), files);
  for (const f of files)
    await screen.findByRole('button', { name: t('import.files.remove', { name: f.name }) });
  await user.click(screen.getByRole('button', { name: t('import.next') }));
  await user.click(screen.getByRole('button', { name: t('import.preview.simulate') }));
  await screen.findByText(t('import.report.nothingWritten'), {}, wait);
}

async function withCatalogue() {
  const store = makeStore();
  const kilo = createKilo({ store, clock: CLOCK, actor: 'seed', role: 'manager' });
  await kilo.createProduct({
    name: 'Lentilles corail',
    category: 'Épicerie',
    kind: 'bulk',
    saleUnit: 'kg',
    vatBps: 550,
    allergens: [],
  });
  return { store, kilo };
}

describe('sales history import', () => {
  it('reports period, months, unmatched and rejected lines, then imports and shows the history', async () => {
    const user = userEvent.setup();
    const { store, kilo } = await withCatalogue();
    renderApp(store, 'management/import' as 'management');
    await toReport(user, [MARCH, APRIL]);

    expect(
      screen.getByText(t('import.sales.period.range', { from: '03/03/2025', to: '02/04/2025' })),
    ).toBeInTheDocument();
    expect(screen.getByText('03/2025')).toBeInTheDocument();
    expect(screen.getByText('04/2025')).toBeInTheDocument();
    expect(within(screen.getByTestId('rejected')).getByText('3,00 €')).toBeInTheDocument();
    expect(within(screen.getByTestId('unmatched')).getByText('Pain au levain')).toBeInTheDocument();
    expect((await kilo.queries.importedSalesHistory()).days).toBe(0);
    await user.click(screen.getByRole('button', { name: t('import.report.export') }));
    expect(vi.mocked(downloadText).mock.calls[0]![1]).not.toContain('Sophie');

    await user.click(screen.getByRole('button', { name: t('import.apply') }));
    await screen.findByText(t('import.result.done'), {}, wait);
    await user.click(screen.getByRole('button', { name: t('import.history.open') }));

    const view = within(await screen.findByTestId('sales-history'));
    expect(await view.findByText(t('import.history.notice'))).toBeInTheDocument();
    expect(view.getByTestId('provisional-m101')).toBeInTheDocument();
    expect(view.getByText('GeskoPro')).toBeInTheDocument();
    expect(view.getByText('19,75 €')).toBeInTheDocument();
    expect(view.getByText('Pain au levain')).toBeInTheDocument();
  });

  it('proposes the catalogue first and recommends a back-office device', async () => {
    const user = userEvent.setup();
    renderApp(makeStore(), 'management/import' as 'management');
    await user.click(await screen.findByRole('button', { name: t('import.sales.open') }, wait));
    expect(screen.getByText(t('import.sales.catalogueFirst.body'))).toBeInTheDocument();
    expect(screen.getByText(t('import.sales.device.body'))).toBeInTheDocument();
    expect(screen.getByText(t('import.sales.files.hint'))).toHaveTextContent('30 Mo');
  });

  it('plans again when the catalogue changed since the report', async () => {
    const user = userEvent.setup();
    const { store, kilo } = await withCatalogue();
    renderApp(store, 'management/import' as 'management');
    await toReport(user, [APRIL]);
    await kilo.createSupplier({ name: 'Nouveau' });
    await user.click(screen.getByRole('button', { name: t('import.apply') }));
    expect(await screen.findByText(t('import.stale.title'), {}, wait)).toBeInTheDocument();
    expect((await kilo.queries.importedSalesHistory()).days).toBe(0);
    await user.click(screen.getByRole('button', { name: t('import.apply') }));
    await waitFor(async () => expect((await kilo.queries.importedSalesHistory()).days).toBe(1));
  });

  it('shows an empty history before any import', async () => {
    const user = userEvent.setup();
    renderApp(makeStore(), 'management/import' as 'management');
    await user.click(await screen.findByRole('button', { name: t('import.history.open') }, wait));
    expect(await screen.findByText(t('import.history.empty'))).toBeInTheDocument();
  });
});
