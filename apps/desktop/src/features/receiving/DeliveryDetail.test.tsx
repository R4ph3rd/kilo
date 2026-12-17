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
    expect(dialog.getAllByRole('cell', { name: 'Lentilles vertes 500 g' })[0]).toBeInTheDocument();
    expect(dialog.getByRole('cell', { name: 'LOT1' })).toBeInTheDocument();
    expect(dialog.getByRole('cell', { name: '18/08/2027' })).toBeInTheDocument();
    expect(dialog.getAllByRole('cell', { name: /12,5/ }).length).toBeGreaterThan(0);
    await user.click(dialog.getByRole('button', { name: t('receiving.detail.close') }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens by keyboard through the Détail button', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'reception');
    const button = await screen.findByRole('button', { name: t('receiving.list.detail') });
    button.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('links to the new product form', async () => {
    const store = makeStore();
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await user.click(await screen.findByRole('button', { name: t('receiving.start.newProduct') }));
    expect(await screen.findByTestId('product-form')).toBeInTheDocument();
  });
});
