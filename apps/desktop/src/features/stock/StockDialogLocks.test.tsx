import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MemoryEventStore } from '@kilo/db';
import { describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { seedDelivered } from '../../test/delivered';
import { holdWrites, twoTaps } from '../../test/held';
import { makeStore, renderApp, seedKilo } from '../../test/helpers';

/** K-RCV-023: a second tap on a stock dialog never writes twice. */

const PRODUCT = 'Lentilles vertes 500 g';

interface Case {
  name: string;
  confirm: string;
  /** Opens the dialog and types valid values. */
  open: (user: ReturnType<typeof userEvent.setup>) => Promise<void>;
  /** Label and typed value of each text field. */
  typed: [string, string][];
  event: string;
}

const CASES: Case[] = [
  {
    name: 'loss',
    confirm: t('stock.loss.confirm'),
    open: async (user) => {
      await user.click(
        await screen.findByRole('button', {
          name: t('stock.loss.openFor', { product: PRODUCT }),
        }),
      );
    },
    typed: [
      [t('stock.loss.qty.piece'), '2'],
      [t('stock.loss.reason'), 'Sachet percé'],
    ],
    event: 'stock.moved',
  },
  {
    name: 'stock settings',
    confirm: t('product.lowStock.confirm'),
    open: async (user) => {
      await user.click(
        await screen.findByRole('button', {
          name: t('stock.settings.open', { product: PRODUCT }),
        }),
      );
    },
    typed: [[t('product.lowStock'), '7']],
    event: 'product.updated',
  },
  {
    name: 'bin refill',
    confirm: t('stock.refill.confirm'),
    open: async (user) => {
      await user.type(await screen.findByLabelText(t('stock.bins.code')), 'BAC-7');
      await user.click(screen.getByRole('button', { name: t('stock.bins.create') }));
      await user.click(await screen.findByRole('button', { name: t('stock.bins.fill') }));
    },
    typed: [[t('stock.refill.qty'), '3,5']],
    event: 'container.filled',
  },
];

const events = async (store: MemoryEventStore) => (await store.all()).map((e) => e.type);

async function ready(c: Case) {
  const store = makeStore();
  await seedDelivered(seedKilo(store));
  const user = userEvent.setup();
  renderApp(store, 'stock');
  await c.open(user);
  const dialog = within(screen.getByRole('dialog'));
  for (const [label, value] of c.typed) {
    const field = dialog.getByLabelText(label);
    await user.clear(field);
    await user.type(field, value);
  }
  const button = (name: string) => dialog.getByRole('button', { name });
  return { store, user, dialog, button };
}

describe.each(CASES)('the $name dialog under the write lock', (c) => {
  it('writes once on two taps', async () => {
    const { store, button } = await ready(c);
    const written = async () => (await events(store)).filter((e) => e === c.event).length;
    const before = await written();
    const held = holdWrites(store);
    twoTaps(button(c.confirm));
    await held.release();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await written()).toBe(before + 1);
  });

  it('cannot be left or changed while it writes', async () => {
    const { store, user, dialog, button } = await ready(c);
    const held = holdWrites(store);
    await user.click(button(c.confirm));
    expect(button(c.confirm)).toBeDisabled();
    expect(button(t('common.cancel'))).toBeDisabled();
    for (const [label] of c.typed) expect(dialog.getByLabelText(label)).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await held.release();
  });

  it('keeps what was typed and is released when the write fails', async () => {
    const { store, user, dialog, button } = await ready(c);
    const before = (await events(store)).length;
    const held = holdWrites(store);
    await user.click(button(c.confirm));
    await held.fail();
    expect(dialog.getByText(t('error.unknown'))).toBeInTheDocument();
    for (const [label, value] of c.typed) {
      expect(dialog.getByLabelText(label)).toHaveValue(value);
      expect(dialog.getByLabelText(label)).toBeEnabled();
    }
    expect(button(c.confirm)).toBeEnabled();
    expect(button(t('common.cancel'))).toBeEnabled();
    expect((await events(store)).length).toBe(before);
  });
});
