import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { seedDelivered } from '../../test/delivered';
import { makeStore, renderApp, seedKilo } from '../../test/helpers';

describe('Delivery detail (item 10)', () => {
  it('opens the received lines when the row is clicked', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'reception');
    const row = (await screen.findByRole('cell', { name: 'BL-S' })).closest('tr')!;
    await user.click(row);
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getAllByRole('cell', { name: /Lentilles vertes 500 g/ })[0]).toBeInTheDocument();
    expect(dialog.getByText('Lot : LOT1')).toBeInTheDocument();
    expect(dialog.getByText('DLC / DDM : 18/08/2027')).toBeInTheDocument();
    expect(dialog.getAllByRole('columnheader')).toHaveLength(3);
    expect(dialog.getAllByRole('cell', { name: /12,5/ }).length).toBeGreaterThan(0);
    await user.click(dialog.getByRole('button', { name: t('receiving.detail.close') }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens by keyboard through the Détail button', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'reception');
    const table = await screen.findByRole('table');
    const button = within(table).getByRole('button', { name: t('receiving.list.detail') });
    button.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('the row is focusable with a meaningful label and opens an information-only dialog', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'reception');
    const row = await screen.findByRole('row', {
      name: t('receiving.list.rowLabel', { number: 'BL-S', supplier: 'Terres du Sud' }),
    });
    row.focus();
    expect(row).toHaveFocus();
    await user.keyboard('{Enter}');
    const dialog = within(await screen.findByRole('dialog'));
    // The info button plus the top-right close cross.
    expect(dialog.getAllByRole('button')).toHaveLength(2);
    expect(dialog.getByRole('button', { name: t('receiving.detail.close') })).toBeVisible();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('links to the new product form', async () => {
    const store = makeStore();
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await user.click(await screen.findByRole('button', { name: t('receiving.start.newProduct') }));
    expect(await screen.findByTestId('product-form')).toBeInTheDocument();
  });
});
