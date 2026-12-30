import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { createKilo } from '@kilo/db';
import { beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { CLOCK, makeStore, renderApp, seedCatalogue } from '../../test/helpers';

/** K-PLT-171 on screen: nothing is added up twice without a choice (review F2, F6). */

const wait = { timeout: 5000 };
const HEADER = 'Date;Code article;Désignation;Quantité;Montant TTC';
const file = (name: string, rows: string[]) =>
  new File([[HEADER, ...rows].join('\n')], name, { type: 'text/csv' });
const row = (day: string, amount: string, code = 'A1') =>
  `${day} 10:00;${code};Article ${code};1;${amount}`;

const MARCH = file('mars.csv', [row('03/03/2025', '10,00'), row('04/03/2025', '20,00')]);
const OTHER = file('mars-bis.csv', [row('03/03/2025', '11,00'), row('04/03/2025', '21,00')]);

beforeEach(() => localStorage.clear());

async function toReport(user: UserEvent, files: File[], source?: string) {
  await user.click(await screen.findByRole('button', { name: t('import.sales.open') }, wait));
  if (source) await user.selectOptions(screen.getByLabelText(t('import.source.label')), source);
  await user.upload(screen.getByLabelText(t('import.files.sales'), { selector: 'input' }), files);
  await waitFor(() =>
    expect(screen.getAllByRole('button', { name: /^Retirer / })).toHaveLength(files.length),
  );
  await user.click(screen.getByRole('button', { name: t('import.next') }));
  await user.click(screen.getByRole('button', { name: t('import.preview.simulate') }));
  await screen.findByText(t('import.report.nothingWritten'), {}, wait);
}

function setup() {
  const user = userEvent.setup();
  const store = makeStore();
  const kilo = createKilo({ store, clock: CLOCK, actor: 'seed', role: 'manager' });
  renderApp(store, 'management/import' as 'management');
  return { user, store, kilo };
}

const fact = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling!;
const kept = () => fact(t('import.sales.keptTotal'));
const leftOut = () => fact(t('import.sales.leftOut'));
const daySelect = (day: string) =>
  screen.getByLabelText(t('import.sales.overlap.day', { day })) as HTMLSelectElement;
const allSelect = () =>
  screen.getByLabelText(t('import.sales.overlap.allDays', { count: 2 })) as HTMLSelectElement;
const ready = () => waitFor(() => expect(daySelect('03/03/2025')).toBeEnabled(), wait);

describe('the same file chosen twice', () => {
  it('counts it once and says so', async () => {
    const { user } = setup();
    await toReport(user, [MARCH, MARCH]);
    const panel = within(screen.getByTestId('repeated-files'));
    expect(panel.getByText(/compté une seule fois\./)).toBeInTheDocument();
    expect(panel.queryByText(/Jours identiques/)).toBeNull();
    expect(kept()).toHaveTextContent('30,00 €');
    expect(leftOut()).toHaveTextContent('0');
    expect(screen.getByRole('button', { name: t('import.apply') })).toBeEnabled();
  });
});

describe('the same day in two different files', () => {
  it('counts it once and says how many days', async () => {
    const { user } = setup();
    await toReport(user, [MARCH, file('mars-suite.csv', [row('04/03/2025', '20,00')])]);
    expect(screen.getByText(t('import.sales.repeated.days', { count: 1 }))).toBeInTheDocument();
    expect(kept()).toHaveTextContent('30,00 €');
  });
});

describe('days on which two files differ', () => {
  it('leaves them out by default, then follows each choice, day by day or all at once', async () => {
    const { user, kilo } = setup();
    await toReport(user, [MARCH, OTHER]);
    expect(screen.getAllByTestId('overlap-day')).toHaveLength(2);
    expect(screen.getByText('mars.csv : 1 ligne(s), 10,00 €')).toBeInTheDocument();
    expect(screen.getByText('mars-bis.csv : 1 ligne(s), 11,00 €')).toBeInTheDocument();
    expect(daySelect('03/03/2025').value).toBe('none');
    expect(kept()).toHaveTextContent('0,00 €');
    expect(leftOut()).toHaveTextContent('2');
    const apply = () =>
      screen.getByRole('button', { name: /^Importer( sans|$)/ }) as HTMLButtonElement;
    expect(apply()).toHaveTextContent(t('import.sales.apply.without', { count: 2 }));
    expect(apply()).toBeDisabled();

    await user.selectOptions(daySelect('03/03/2025'), 'one:1');
    await ready();
    expect(kept()).toHaveTextContent('11,00 €');
    expect(leftOut()).toHaveTextContent('1');
    expect(apply()).toHaveTextContent(t('import.sales.apply.withoutOne'));
    expect(screen.getByTestId('left-out')).toBeInTheDocument();
    expect(allSelect().value).toBe('');

    await user.selectOptions(allSelect(), 'all');
    await ready();
    expect(kept()).toHaveTextContent('62,00 €');
    expect(leftOut()).toHaveTextContent('0');
    expect(apply()).toHaveTextContent(t('import.apply'));
    expect((await kilo.queries.importedSalesHistory()).days).toBe(0);

    await user.click(apply());
    await screen.findByText(t('import.result.done'), {}, wait);
    const history = await kilo.queries.importedSalesHistory();
    expect(history.days).toBe(2);
  });

  it('keeps the other choices when a day with Kilo sales is ticked', async () => {
    const { user, kilo } = setup();
    const { packaged } = await seedCatalogue(kilo);
    await kilo.setSetting('store.name', 'Boutique test');
    await kilo.recordOpeningStock({
      productId: packaged.id,
      source: 'geskopro',
      lots: [{ quantity: 5000, lotNumber: 'L', expiry: '2027-06-01', expiryKind: 'DLC' }],
    });
    await kilo.setManualPrice(packaged.id, 2_500_000);
    // A sale of Kilo on the day of the test clock.
    await kilo.completeSale({
      lines: [{ kind: 'unit', productId: packaged.id, quantityMilli: 1000 }],
      payments: [{ method: 'cash', amountMicros: 2_500_000 }],
    });
    const today = row('05/01/2026', '5,00');
    await toReport(user, [
      file('a.csv', [row('03/03/2025', '10,00'), today]),
      file('b.csv', [row('03/03/2025', '11,00'), today]),
    ]);
    await user.selectOptions(daySelect('03/03/2025'), 'one:1');
    await ready();
    const tick = screen.getByLabelText(t('import.sales.kiloDays.include', { day: '05/01/2026' }));
    await user.click(tick);
    await waitFor(() => expect(kept()).toHaveTextContent('16,00 €'), wait);
    expect(daySelect('03/03/2025').value).toBe('one:1');
    await ready();
    await user.selectOptions(daySelect('03/03/2025'), 'one:0');
    await waitFor(() => expect(kept()).toHaveTextContent('15,00 €'), wait);
    expect(
      screen.getByLabelText(t('import.sales.kiloDays.include', { day: '05/01/2026' })),
    ).toBeChecked();
  });
});

describe('days the history already holds', () => {
  async function imported(user: UserEvent, files: File[]) {
    await toReport(user, files);
    await user.click(screen.getByRole('button', { name: t('import.apply') }));
    await screen.findByText(t('import.result.done'), {}, wait);
    await user.click(screen.getByRole('button', { name: t('import.quit') }));
  }

  it('says that a changed day replaces the stored one', async () => {
    const { user } = setup();
    await imported(user, [MARCH]);
    await toReport(user, [
      file('mars.csv', [row('03/03/2025', '12,00'), row('04/03/2025', '20,00')]),
    ]);
    const panel = within(screen.getByTestId('replaced-days'));
    expect(panel.getByText(t('import.sales.replaced.body'))).toBeInTheDocument();
    expect(panel.getByText('03/03/2025 : 10,00 € remplacé par 12,00 €')).toBeInTheDocument();
  });

  it('leaves out the days of another source until the person adds them', async () => {
    const { user } = setup();
    await imported(user, [MARCH]);
    await toReport(user, [MARCH], 'autre');
    const panel = within(screen.getByTestId('other-source'));
    expect(panel.getAllByText(/contient déjà les mêmes ventes/)).toHaveLength(2);
    expect(leftOut()).toHaveTextContent('2');
    await user.click(
      panel.getByLabelText(t('import.sales.otherSource.add', { day: '03/03/2025' })),
    );
    await waitFor(() => expect(leftOut()).toHaveTextContent('1'), wait);
    await waitFor(
      () =>
        expect(
          panel.getByLabelText(t('import.sales.otherSource.addAll', { count: 2 })),
        ).toBeEnabled(),
      wait,
    );
    await user.click(panel.getByLabelText(t('import.sales.otherSource.addAll', { count: 2 })));
    await waitFor(() => expect(leftOut()).toHaveTextContent('0'), wait);
    expect(kept()).toHaveTextContent('30,00 €');
  });
});

describe('lines taken in by a quote', () => {
  it('are counted with their file and line in the sales report', async () => {
    const { user } = setup();
    await toReport(user, [
      file('guillemet.csv', [
        '03/03/2025 10:00;A1;"Huile',
        '04/03/2025 10:00;A1;Sucre;1;2,00',
        '05/03/2025 10:00;A1;Sel";1;3,00',
      ]),
    ]);
    const box = within(screen.getByTestId('swallowed-rows'));
    expect(box.getByText(/^guillemet\.csv, ligne 2 : \d+ ligne/)).toBeInTheDocument();
  });
});

it('counts the lines taken in by a quote in the catalogue report too', async () => {
  const { user } = setup();
  await user.click(await screen.findByRole('button', { name: t('import.catalogue.open') }, wait));
  const products = new File(
    [
      [
        'Code article;Désignation;Unité;Prix TTC',
        'A1;"Huile',
        'A2;Sucre;kg;2,00',
        'A3;Sel";kg;3,00',
      ].join('\n'),
    ],
    'produits.csv',
    { type: 'text/csv' },
  );
  const picker = within(screen.getByTestId('file-products'));
  await user.upload(
    picker.getByLabelText(t('import.files.products'), { selector: 'input' }),
    products,
  );
  await picker.findByRole('button', { name: t('import.files.remove', { name: products.name }) });
  await user.click(screen.getByRole('button', { name: t('import.next') }));
  await user.click(await screen.findByRole('button', { name: t('import.next') }, wait));
  await user.click(await screen.findByRole('button', { name: t('import.preview.simulate') }, wait));
  const box = within(await screen.findByTestId('swallowed-rows', {}, wait));
  expect(box.getByText(/^produits\.csv, ligne 2 : \d+ ligne/)).toBeInTheDocument();
});
