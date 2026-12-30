import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import {
  burst,
  gs1,
  GTIN_A,
  GTIN_A14,
  makeStore,
  renderApp,
  seedCatalogue,
  seedKilo,
} from '../../test/helpers';
import { validatedMessage } from './model';

type Store = ReturnType<typeof makeStore>;

/** K-RCV-017c: what may happen while « Confirmer la ligne » is being written. */

const UNKNOWN = '4006381333931';
const COMPLETE = gs1(GTIN_A14, '270818', 'LOT42');
const NAME = 'Lentilles vertes 500 g';

/**
 * A scanner read, which starts well after whatever was typed before: without the gap, a test
 * fast enough would glue the burst to the last keys of `user.type`.
 */
function scan(code: string, target?: Element) {
  const later = Date.now() + 1000;
  const spy = vi.spyOn(Date, 'now').mockReturnValue(later);
  try {
    burst(code, target);
  } finally {
    spy.mockRestore();
  }
}

/** Holds every write until `release`, or until `fail`. */
function holdStore(store: Store) {
  let release!: () => void;
  let fail!: () => void;
  const gate = new Promise<void>((resolve, reject) => {
    release = resolve;
    fail = () => reject(new Error('write failed'));
  });
  const append = store.append.bind(store);
  const spy = vi.spyOn(store, 'append').mockImplementation(async (event) => {
    await gate;
    return append(event);
  });
  return {
    release: () => act(async () => release()),
    fail: () =>
      act(async () => {
        spy.mockRestore();
        fail();
      }),
  };
}

const lines = async (store: Store) => {
  const s = await seedKilo(store).state();
  return [...s.deliveries.keys()].flatMap((id) => s.activeLines(id));
};
const lot = () => screen.getByLabelText(t('receiving.line.lot')) as HTMLInputElement;
const button = (name: string) => screen.getByRole('button', { name });
const confirmButton = () => button(t('receiving.line.confirm'));
const editorGone = () => waitFor(() => expect(screen.queryByTestId('line-editor')).toBeNull());

/**
 * The editor of the next parcel: its lot is empty. Waiting for « an editor » would be satisfied by
 * the one being written, which is still on screen.
 */
const nextEditor = () =>
  waitFor(() => {
    expect(screen.getByTestId('line-editor')).toBeInTheDocument();
    expect(lot()).toHaveValue('');
  });

/** A line editor open and filled in, ready to be confirmed. */
async function openLine() {
  const store = makeStore();
  await seedCatalogue(seedKilo(store));
  const user = userEvent.setup();
  renderApp(store, 'reception');
  await user.selectOptions(
    await screen.findByLabelText(t('receiving.start.supplier')),
    'Terres du Sud',
  );
  await user.type(screen.getByLabelText(t('receiving.start.number')), 'BL-P');
  await user.click(button(t('receiving.start.open')));
  await screen.findByText(t('receiving.step.scan'));
  scan(GTIN_A);
  await screen.findByTestId('line-editor');
  await user.type(lot(), 'M1');
  await user.type(screen.getByLabelText(t('receiving.line.dlc')), '01/06/2027');
  return { store, user };
}

/** The same line written, then shown again in its editor with a new lot typed. */
async function editLine() {
  const { store, user } = await openLine();
  await user.click(confirmButton());
  await editorGone();
  await user.click(
    within(screen.getByRole('article')).getByRole('button', {
      name: `${t('receiving.lines.edit')} : ${NAME}`,
    }),
  );
  await user.clear(lot());
  await user.type(lot(), 'M2');
  return { store, user };
}

describe('a confirmation still being written', () => {
  it('takes one line from two taps', async () => {
    const { store } = await openLine();
    const held = holdStore(store);
    const confirm = confirmButton();
    act(() => {
      fireEvent.click(confirm);
      fireEvent.click(confirm);
    });
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    await held.release();
    await editorGone();
    expect(await lines(store)).toMatchObject([{ packCount: 1, lotNumber: 'M1' }]);
  });

  it('cannot be cancelled, edited or re-linked until it is done', async () => {
    const { store, user } = await openLine();
    const held = holdStore(store);
    await user.click(confirmButton());
    expect(button(t('common.cancel'))).toBeDisabled();
    expect(button(t('receiving.wrongProduct'))).toBeDisabled();
    expect(button(t('receiving.search.open'))).toBeDisabled();
    expect(lot()).toBeDisabled();
    await user.click(button(t('common.cancel')));
    await user.type(lot(), 'ZZ');
    expect(screen.getByTestId('line-editor')).toBeInTheDocument();
    expect(lot()).toHaveValue('M1');
    await held.release();
    await editorGone();
    expect(await lines(store)).toMatchObject([{ lotNumber: 'M1' }]);
  });

  it('gives the editor back when the write fails, with what was typed', async () => {
    const { store, user } = await openLine();
    const held = holdStore(store);
    await user.click(confirmButton());
    await held.fail();
    await waitFor(() => expect(confirmButton()).toBeEnabled());
    expect(lot()).toHaveValue('M1');
    expect(await lines(store)).toHaveLength(0);
    await user.click(confirmButton());
    await editorGone();
    expect(await lines(store)).toHaveLength(1);
  });

  it.each([
    ['another code', UNKNOWN, 1, 'product-form'],
    ['the same code', GTIN_A, 1, 'line-editor'],
    ['a complete code', COMPLETE, 2, null],
  ] as const)('handles a scan of %s once the line is written', async (_, code, count, shown) => {
    const { store, user } = await openLine();
    const held = holdStore(store);
    await user.click(confirmButton());
    scan(code);
    await held.release();
    await waitFor(async () => expect(await lines(store)).toHaveLength(count));
    expect((await lines(store))[0]).toMatchObject({ packCount: 1, lotNumber: 'M1' });
    if (shown === 'line-editor') await nextEditor();
    else if (shown) expect(await screen.findByTestId(shown)).toBeInTheDocument();
    else await editorGone();
    expect(screen.queryByTestId('held-codes')).toBeNull();
  });

  it.each([
    ['the same code', GTIN_A],
    ['a lot read in the code', ']C110LOT9'],
  ])('does not lose a scan of %s read just before the tap', async (_, code) => {
    const { store } = await openLine();
    act(() => {
      scan(code);
      fireEvent.click(confirmButton());
    });
    await waitFor(async () => expect(await lines(store)).toHaveLength(1));
    expect((await lines(store))[0]).toMatchObject({ packCount: 1, lotNumber: 'M1' });
    // Not swallowed by the line that was being written: it gets its own turn.
    if (code === GTIN_A) await nextEditor();
    else expect(await screen.findByTestId('product-form')).toBeInTheDocument();
  });

  it('does not offer a held code as the lot of a line being written', async () => {
    const { store, user } = await openLine();
    scan(UNKNOWN, lot());
    await screen.findByRole('button', { name: t('receiving.held.useAsLot') });
    const held = holdStore(store);
    await user.click(confirmButton());
    expect(screen.queryByRole('button', { name: t('receiving.held.useAsLot') })).toBeNull();
    await held.release();
    await editorGone();
    expect(screen.getByTestId('held-codes')).toHaveTextContent(UNKNOWN);
  });
});

describe('« Valider » tapped while a confirmation is pending', () => {
  it('validates once the line is written', async () => {
    const { store, user } = await openLine();
    const held = holdStore(store);
    await user.click(confirmButton());
    await user.click(button(t('receiving.validate.button')));
    await held.release();
    expect(await screen.findByText(validatedMessage(1, 1))).toBeInTheDocument();
  });

  it('does not validate over a scan still waiting for its turn', async () => {
    const { store } = await openLine();
    act(() => {
      scan(GTIN_A);
      fireEvent.click(confirmButton());
      fireEvent.click(button(t('receiving.validate.button')));
    });
    await nextEditor();
    expect(await lines(store)).toHaveLength(1);
    expect(await seedKilo(store).queries.register({})).toHaveLength(0);
  });
});

describe('a saved change still being written', () => {
  it('takes one change from two taps, and keeps the line from a tap on « Supprimer »', async () => {
    const { store, user } = await editLine();
    const before = (await store.all()).length;
    const held = holdStore(store);
    const save = button(t('receiving.lines.save'));
    const remove = button(`${t('receiving.lines.remove')} : ${NAME}`);
    act(() => {
      fireEvent.click(save);
      fireEvent.click(save);
    });
    expect(remove).toBeDisabled();
    expect(button(t('common.cancel'))).toBeDisabled();
    expect(lot()).toBeDisabled();
    await user.click(remove);
    await user.click(button(t('common.cancel')));
    expect(screen.queryByRole('dialog')).toBeNull();
    await held.release();
    await editorGone();
    expect(await lines(store)).toMatchObject([{ lotNumber: 'M2', packCount: 1 }]);
    expect(await store.all()).toHaveLength(before + 1);
  });

  it.each([
    ['before', false],
    ['after', true],
  ])('does not lose a same-code scan read %s the tap', async (_, after) => {
    const { store } = await editLine();
    const held = holdStore(store);
    act(() => {
      if (!after) scan(GTIN_A);
      fireEvent.click(button(t('receiving.lines.save')));
      if (after) scan(GTIN_A);
    });
    await held.release();
    await waitFor(async () => expect(await lines(store)).toMatchObject([{ lotNumber: 'M2' }]));
    // The second parcel has its own editor, to be confirmed.
    await nextEditor();
  });
});
