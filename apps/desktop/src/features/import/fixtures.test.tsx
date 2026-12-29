// K-PLT-163: the wizards on the files of `analytics/fixtures/import/` against `expected.json`,
// which the analytics package computes from its own records. Never edit it to make this pass.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { createKilo, type EventStore, type MemoryEventStore } from '@kilo/db';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eur } from '@kilo/design-system';
import { t } from '../../i18n';
import { frDate } from '../../lib/format';
import { App } from '../../App';
import { makeStore, MANAGER } from '../../test/helpers';
import { frMonth } from './months';

vi.mock('../../lib/download', () => ({ downloadText: vi.fn() }));

vi.setConfig({ testTimeout: 90_000 });
const wait = { timeout: 30_000 };

const ROOT = resolve(process.cwd(), '../../analytics/fixtures/import');
const expected = JSON.parse(readFileSync(resolve(ROOT, 'expected.json'), 'utf8'));
const sets = expected.sets;

const SLOTS = {
  suppliers: 'fournisseurs.csv',
  products: 'produits.csv',
  references: 'references.csv',
  stock: 'stock.csv',
} as const;
type Slot = keyof typeof SLOTS;
const ENTITIES = ['supplier', 'product', 'reference', 'stock'] as const;
const ACTIONS = ['conflict', 'rejected', 'create', 'update', 'unchanged'] as const;

// After the last day of the fixture sales: an earlier clock would set them aside as future days.
const CLOCK = () => '2026-12-01T09:00:00.000Z';

function renderImport(store: MemoryEventStore) {
  window.location.hash = '#/management/import';
  return render(<App store={store} clock={CLOCK} initialUser={MANAGER} />);
}

const fixture = (folder: string, name: string) =>
  new File([new Uint8Array(readFileSync(resolve(ROOT, folder, name)))], name, {
    type: 'text/csv',
  });

beforeEach(() => localStorage.clear());

async function chooseAndSimulate(
  user: UserEvent,
  folder: string,
  files: Partial<Record<Slot, string>>,
) {
  await user.click(await screen.findByRole('button', { name: t('import.catalogue.open') }, wait));
  for (const [slot, name] of Object.entries(files)) {
    const box = screen.getByTestId(`file-${slot}`);
    await user.upload(
      within(box).getByLabelText(t(`import.files.${slot as Slot}`), { selector: 'input' }),
      fixture(folder, name),
    );
    await within(box).findByRole('button', { name: t('import.files.remove', { name }) }, wait);
  }
  await user.click(screen.getByRole('button', { name: t('import.next') }));
  // The suggested columns are enough for every file: nothing is chosen by hand.
  await user.click(await screen.findByRole('button', { name: t('import.next') }));
  await user.click(await screen.findByRole('button', { name: t('import.preview.simulate') }, wait));
  await screen.findByTestId('import-defaults', {}, wait);
}

const allFiles = () => ({ ...SLOTS });

/** The counts table of the report, as the person reads it. */
function shownCounts() {
  const table = screen.getAllByRole('table')[0]!;
  const rows = within(table).getAllByRole('row').slice(1);
  return Object.fromEntries(
    rows.map((row, i) => {
      const cells = within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent);
      expect(cells[0]).toBe(t(`import.entity.${ENTITIES[i]!}`));
      return [ENTITIES[i]!, Object.fromEntries(ACTIONS.map((a, n) => [a, Number(cells[n + 1])]))];
    }),
  );
}

async function apply(user: UserEvent) {
  const confirm = screen.queryByLabelText(
    t('import.defaults.confirm', { vat: t('import.vat', { rate: '5,5' }) }),
  );
  if (confirm) await user.click(confirm);
  const open = Object.values(shownCounts()).reduce((n, c) => n + c.conflict!, 0);
  if (open)
    await user.click(screen.getByLabelText(t('import.conflicts.acknowledge', { count: open })));
  await user.click(screen.getByRole('button', { name: t('import.apply') }));
  await screen.findByText(t('import.result.done'), {}, wait);
}

const reader = (store: EventStore) =>
  createKilo({ store, clock: CLOCK, actor: 'test', role: 'manager' });

/** Opening quantities written to the log, per article of the former till. */
async function openingQuantities(store: EventStore) {
  const state = await reader(store).state();
  const out: Record<string, number[]> = {};
  for (const e of await store.all()) {
    const opening =
      (e.type === 'stock.moved' && e.payload.reason === 'opening') ||
      e.type === 'stock.opening_pending';
    if (!opening) continue;
    const { productId, quantity } = e.payload as { productId: string; quantity: number };
    (out[state.products.get(productId)!.externalRef!.id] ??= []).push(quantity);
  }
  for (const list of Object.values(out)) list.sort((a, b) => a - b);
  return out;
}

async function importClean(user: UserEvent) {
  const store = makeStore();
  renderImport(store);
  await chooseAndSimulate(user, 'clean', allFiles());
  return store;
}

describe('catalogue wizard on the fixtures', () => {
  it('clean: the report shows the expected counts and the result matches', async () => {
    const user = userEvent.setup();
    const store = await importClean(user);
    expect(shownCounts()).toEqual(sets.clean.plan);
    expect(screen.queryByText(t('import.conflicts.title', { count: 0 }))).toBeNull();
    await apply(user);
    const catalogue = await reader(store).queries.catalogue();
    expect(catalogue).toHaveLength(sets.clean.plan.product.create);
    expect(await reader(store).queries.openingStockToComplete()).toHaveLength(
      sets.clean.stockReasons.to_complete,
    );
  });

  it('reimport: counts on top of the clean catalogue', async () => {
    const user = userEvent.setup();
    const store = await importClean(user);
    await apply(user);
    cleanup();
    renderImport(store);
    await chooseAndSimulate(user, 'reimport', allFiles());
    expect(shownCounts()).toEqual(sets.reimport.plan);
    await apply(user);
    expect(await reader(store).queries.catalogue()).toHaveLength(
      sets.clean.plan.product.create + sets.reimport.plan.product.create,
    );
  });

  async function dirtyReport(user: UserEvent) {
    const store = makeStore();
    renderImport(store);
    await chooseAndSimulate(user, 'dirty', allFiles());
    return store;
  }

  /** Opens the conflict of one stock line and picks a choice. */
  async function resolveStock(user: UserEvent, line: number, choice: string) {
    const rows = within(screen.getByTestId('import-lines')).getAllByRole('row');
    const row = rows.find((r) => {
      const cells = within(r)
        .queryAllByRole('cell')
        .map((c) => c.textContent);
      return cells[0] === String(line) && cells[1] === 'stock.csv';
    })!;
    await user.click(within(row).getByRole('button', { name: t('import.conflict.open') }));
    const dialog = within(screen.getByRole('dialog'));
    await user.selectOptions(
      dialog.getByLabelText(t('import.conflict.choice')),
      dialog.getByRole('option', { name: choice }),
    );
    await user.click(dialog.getByRole('button', { name: t('import.conflict.apply') }));
    await screen.findByText(t('import.conflicts.resolved', { count: 1 }), {}, wait);
  }

  it('dirty: counts, conflicts offered and opening stock', async () => {
    const user = userEvent.setup();
    const store = await dirtyReport(user);
    expect(shownCounts()).toEqual(sets.dirty.plan);
    const conflicts = Object.values(sets.dirty.plan as Record<string, { conflict: number }>)
      .map((c) => c.conflict)
      .reduce((a, b) => a + b, 0);
    expect(screen.getByText(t('import.conflicts.title', { count: conflicts }))).toBeInTheDocument();
    await apply(user);
    expect(await openingQuantities(store)).toEqual(sets.dirty.openingQuantities);

    // A packaged line whose date can be read both ways waits in the list to complete.
    const todo = within(screen.getByTestId('to-complete'));
    expect(
      within(todo.getAllByRole('table')[0]!).getByText("Galettes d'essai"),
    ).toBeInTheDocument();
    const pending = await reader(store).queries.openingStockToComplete();
    const state = await reader(store).state();
    const ambiguous = pending.filter(
      (p) => state.products.get(p.productId)!.externalRef!.id === 'D012',
    );
    expect(ambiguous).toHaveLength(1);
    expect(ambiguous[0]!.expiry ?? null).toBeNull();
  });

  it('dirty: a duplicated stock line can be added', async () => {
    const user = userEvent.setup();
    const store = await dirtyReport(user);
    const wanted = sets.dirty.resolutionCases[0];
    expect(wanted.resolutions).toEqual([
      { action: 'create', entity: 'stock', file: 'stock.csv', line: 3 },
    ]);
    await resolveStock(user, 3, t('import.choice.addStock'));
    expect(shownCounts()).toEqual(wanted.plan);
    await apply(user);
    expect(await openingQuantities(store)).toEqual(wanted.openingQuantities);
  });

  it('dirty: a duplicated stock line can be left aside', async () => {
    const user = userEvent.setup();
    const store = await dirtyReport(user);
    await resolveStock(user, 3, t('import.choice.skip'));
    const { stock } = sets.dirty.plan;
    expect(shownCounts().stock).toEqual({
      ...stock,
      conflict: stock.conflict - 1,
      rejected: stock.rejected + 1,
    });
    await apply(user);
    expect(await openingQuantities(store)).toEqual(sets.dirty.openingQuantities);
  });

  it('lost zeros: every line is a conflict and nothing is written by itself', async () => {
    const user = userEvent.setup();
    const store = await importClean(user);
    await apply(user);
    cleanup();
    renderImport(store);
    await chooseAndSimulate(user, 'dirty', { products: 'produits_zeros_perdus.csv' });
    expect(shownCounts()).toEqual(sets.lostZeros.plan);
    expect(screen.getAllByRole('button', { name: t('import.conflict.open') })).toHaveLength(
      sets.lostZeros.plan.product.conflict,
    );
    expect(screen.getByRole('button', { name: t('import.apply') })).toBeDisabled();
  });
});

describe('sales wizard on the fixtures', () => {
  interface Sales {
    acceptedLines: number;
    totalTtcMicros: number;
    period: { from: string; to: string };
    months: Record<string, number>;
    rejected: { line: number }[];
  }

  async function salesReport(user: UserEvent, folder: string) {
    await user.click(await screen.findByRole('button', { name: t('import.sales.open') }, wait));
    await user.upload(
      screen.getByLabelText(t('import.files.sales'), { selector: 'input' }),
      fixture(folder, 'ventes.csv'),
    );
    await screen.findByRole(
      'button',
      { name: t('import.files.remove', { name: 'ventes.csv' }) },
      wait,
    );
    await user.click(screen.getByRole('button', { name: t('import.next') }));
    await user.click(screen.getByRole('button', { name: t('import.preview.simulate') }));
    await screen.findByText(t('import.report.nothingWritten'), {}, wait);
  }

  function expectReport(want: Sales) {
    expect(
      screen.getByText(
        t('import.sales.period.range', {
          from: frDate(want.period.from),
          to: frDate(want.period.to),
        }),
      ),
    ).toBeInTheDocument();
    for (const [month, total] of Object.entries(want.months)) {
      const cell = screen.getByRole('cell', { name: frMonth(month) });
      expect(cell.closest('tr')!.textContent).toContain(eur(total));
    }
    if (want.rejected.length === 0) return;
    const rejected = within(screen.getByTestId('rejected'));
    for (const r of want.rejected)
      expect(rejected.getByRole('cell', { name: String(r.line) })).toBeInTheDocument();
  }

  async function history(store: EventStore) {
    const months = (await reader(store).queries.importedSalesHistory()).months;
    return Object.fromEntries(months.map((m) => [m.month, m.totalTtcMicros]));
  }

  async function applySales(user: UserEvent) {
    await user.click(screen.getByRole('button', { name: t('import.apply') }));
    await screen.findByText(t('import.result.done'), {}, wait);
  }

  it('clean then reimport: months, rejected lines and history', async () => {
    const user = userEvent.setup();
    const store = await importClean(user);
    await apply(user);
    cleanup();
    renderImport(store);
    await salesReport(user, 'clean');
    expectReport(sets.clean.sales);
    await applySales(user);
    expect(await history(store)).toEqual(sets.clean.sales.months);
    cleanup();

    renderImport(store);
    await chooseAndSimulate(user, 'reimport', allFiles());
    await apply(user);
    cleanup();
    renderImport(store);
    await salesReport(user, 'reimport');
    expectReport(sets.reimport.sales);
    await applySales(user);
    expect(await history(store)).toEqual(sets.reimport.historyMonthsAfterApply);
  });

  it('dirty sales on the clean catalogue', async () => {
    const user = userEvent.setup();
    const store = await importClean(user);
    await apply(user);
    cleanup();
    renderImport(store);
    await salesReport(user, 'dirty');
    expectReport(sets.dirtySales.sales);
    await applySales(user);
    expect(await history(store)).toEqual(sets.dirtySales.sales.months);
  });
});
