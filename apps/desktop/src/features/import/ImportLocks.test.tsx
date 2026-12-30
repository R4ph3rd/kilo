import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createKilo } from '@kilo/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { holdWrites, twoTaps } from '../../test/held';
import { CLOCK, makeStore, renderApp } from '../../test/helpers';

const launches = vi.hoisted(() => ({ catalogue: 0, sales: 0 }));
vi.mock('@kilo/db', async (original) => {
  const db = await original<typeof import('@kilo/db')>();
  return {
    ...db,
    createKilo: (...args: Parameters<typeof db.createKilo>) => {
      const kilo = db.createKilo(...args);
      return {
        ...kilo,
        applyImport: (...a: Parameters<typeof kilo.applyImport>) => {
          launches.catalogue++;
          return kilo.applyImport(...a);
        },
        applySalesImport: (...a: Parameters<typeof kilo.applySalesImport>) => {
          launches.sales++;
          return kilo.applySalesImport(...a);
        },
      };
    },
  };
});

/** K-RCV-019: two taps on « Importer » run the import once. */

const wait = { timeout: 5000 };
const csv = (name: string, rows: string[]) =>
  new File([rows.join('\n')], name, { type: 'text/csv' });

beforeEach(() => {
  localStorage.clear();
  launches.catalogue = 0;
  launches.sales = 0;
});

describe('two taps on the launch of an import', () => {
  it('catalogue: every product once', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    renderApp(store, 'management/import' as 'management');
    await user.click(await screen.findByRole('button', { name: t('import.catalogue.open') }, wait));
    const file = csv('produits.csv', [
      'Code article;Désignation;Unité;Prix TTC',
      'A1;Lentilles corail;kg;6,30',
      'A2;Confiture de figues;pièce;4,50',
    ]);
    const picker = within(screen.getByTestId('file-products'));
    await user.upload(
      picker.getByLabelText(t('import.files.products'), { selector: 'input' }),
      file,
    );
    await picker.findByRole('button', { name: t('import.files.remove', { name: file.name }) });
    await user.click(screen.getByRole('button', { name: t('import.next') }));
    await user.click(await screen.findByRole('button', { name: t('import.next') }));
    await user.click(
      await screen.findByRole('button', { name: t('import.preview.simulate') }, wait),
    );
    await screen.findByTestId('import-defaults', {}, wait);
    await user.click(
      screen.getByLabelText(
        t('import.defaults.confirm', { vat: t('import.vat', { rate: '5,5' }) }),
      ),
    );
    const held = holdWrites(store);
    twoTaps(screen.getByRole('button', { name: t('import.apply') }));
    await held.release();
    await screen.findByText(t('import.result.done'), {}, wait);
    expect(launches.catalogue).toBe(1);
    const created = (await store.all()).filter((e) => e.type === 'product.created');
    expect(created).toHaveLength(2);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(t('import.stale.title'))).toBeNull();
  });

  it('sales history: every sale once', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    await createKilo({ store, clock: CLOCK, actor: 'seed', role: 'manager' }).createProduct({
      name: 'Lentilles corail',
      category: 'Épicerie',
      kind: 'bulk',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
    });
    renderApp(store, 'management/import' as 'management');
    await user.click(await screen.findByRole('button', { name: t('import.sales.open') }, wait));
    const file = csv('mars.csv', [
      'Date;Code article;Désignation;Quantité;Montant TTC',
      '03/03/2025 10:15;A1;Lentilles corail;1,5;9,45',
    ]);
    await user.upload(screen.getByLabelText(t('import.files.sales'), { selector: 'input' }), file);
    await screen.findByRole('button', { name: t('import.files.remove', { name: file.name }) });
    await user.click(screen.getByRole('button', { name: t('import.next') }));
    await user.click(screen.getByRole('button', { name: t('import.preview.simulate') }));
    await screen.findByText(t('import.report.nothingWritten'), {}, wait);
    const before = (await store.all()).length;
    const held = holdWrites(store);
    twoTaps(screen.getByRole('button', { name: t('import.apply') }));
    await held.release();
    await screen.findByRole('button', { name: t('import.history.open') }, wait);
    expect(launches.sales).toBe(1);
    const after = await store.all();
    const imported = after.slice(before);
    expect(new Set(imported.map((e) => e.type)).size).toBe(imported.length);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(t('import.stale.title'))).toBeNull();
  });
});
