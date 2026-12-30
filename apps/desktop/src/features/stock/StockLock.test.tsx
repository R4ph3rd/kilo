import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { holdWrites, twoTaps } from '../../test/held';
import { makeStore, renderApp } from '../../test/helpers';

async function sheet() {
  const user = userEvent.setup();
  const store = makeStore();
  renderApp(store, 'stock');
  await user.click(await screen.findByRole('button', { name: t('stock.new.open') }));
  const form = within(screen.getByTestId('product-form'));
  await user.type(form.getByLabelText(t('receiving.product.name')), 'Miel 250 g');
  await user.click(form.getByLabelText(t('receiving.product.allergens.none')));
  return { user, store, form };
}

const products = async (store: ReturnType<typeof makeStore>) =>
  (await store.all()).filter((e) => e.type === 'product.created').length;

describe('product sheet of Stock under the write lock', () => {
  it('makes one product from two taps, the sheet locked while it writes', async () => {
    const { store, form } = await sheet();
    const held = holdWrites(store);
    twoTaps(form.getByRole('button', { name: t('receiving.product.submit') }));
    expect(form.getByLabelText(t('receiving.product.name'))).toBeDisabled();
    expect(form.getByRole('button', { name: t('common.cancel') })).toBeDisabled();
    await held.release();
    await waitFor(() => expect(screen.queryByTestId('product-form')).toBeNull());
    expect(await products(store)).toBe(1);
  });

  it('keeps what was typed and shows the error when the write fails', async () => {
    const { user, store, form } = await sheet();
    const held = holdWrites(store);
    await user.click(form.getByRole('button', { name: t('receiving.product.submit') }));
    await held.fail();
    expect(screen.getByText(t('error.unknown'))).toBeInTheDocument();
    expect(form.getByLabelText(t('receiving.product.name'))).toHaveValue('Miel 250 g');
    expect(form.getByLabelText(t('receiving.product.name'))).toBeEnabled();
    expect(await products(store)).toBe(0);
  });
});
