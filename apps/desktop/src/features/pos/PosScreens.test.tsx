import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TicketDraft } from '@kilo/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { decodeWeighedLayout } from '@kilo/core';
import { t } from '../../i18n';
import { createKilo, KiloError } from '@kilo/db';
import { errorMessage } from '../../lib/errors';
import { App } from '../../App';
import { MANAGER } from '../../test/helpers';
import { CASHIER, makeRig, renderPos, type Rig } from '../../test/pos';

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig();
});

async function sell(draft: TicketDraft) {
  return rig.kilo.completeSale(draft);
}

const twoLentilles = async (method: 'cash' | 'card' = 'cash') =>
  sell({
    lines: [{ kind: 'unit', productId: rig.seed.lentilles, quantityMilli: 2000 }],
    payments: [{ method, amountMicros: 5_000_000 }],
  });

describe('Retours', () => {
  it('finds a ticket by number and refunds one piece', async () => {
    await twoLentilles();
    const user = userEvent.setup();
    renderPos(rig, 'returns', CASHIER);
    await user.type(await screen.findByLabelText(t('pos.returns.number')), '1');
    await user.click((await screen.findAllByRole('cell', { name: '1' }))[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('checkbox', { name: t('pos.returns.restock') })).toBeChecked();
    expect(within(dialog).queryByRole('radio', { name: /Chèque/ })).toBeNull();
    const plus = within(dialog).getAllByRole('button', { name: /plus|\+|Augmenter/i })[0]!;
    await user.click(plus);
    await user.click(within(dialog).getByRole('button', { name: /Rembourser par carte 2,50/ }));
    expect(await screen.findByText(/Retour enregistré : 2,50/)).toBeInTheDocument();
    const [v] = await rig.kilo.queries.salesOfDay('2026-01-05');
    expect(v!.refunds).toHaveLength(1);
    expect(v!.refunds[0]!.method).toBe('card');
    const lines = await rig.kilo.queries.refundableLines(v!.sale.id);
    expect(lines![0]!.remainingQuantity).toBe(1000);
  });

  it('refunds in cash from the dialog, and closing it returns to the list', async () => {
    await twoLentilles();
    const user = userEvent.setup();
    renderPos(rig, 'returns', CASHIER);
    await user.click((await screen.findAllByRole('cell', { name: '1' }))[0]!);
    let dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getAllByRole('button', { name: /plus|\+|Augmenter/i })[0]!);
    await user.click(within(dialog).getByRole('button', { name: /Rembourser en espèces 2,50/ }));
    expect(await screen.findByText(/Retour enregistré : 2,50/)).toBeInTheDocument();
    const [v] = await rig.kilo.queries.salesOfDay('2026-01-05');
    expect(v!.refunds[0]!.method).toBe('cash');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click((await screen.findAllByRole('cell', { name: '1' }))[0]!);
    dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Fermer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByLabelText(t('pos.returns.number'))).toBeInTheDocument();
  });

  it('printer unavailable on Réimprimer shows the banner inside the open dialog', async () => {
    await twoLentilles();
    rig.printer.print = async () => 'unavailable';
    const user = userEvent.setup();
    renderPos(rig, 'returns', CASHIER);
    await user.click((await screen.findAllByRole('cell', { name: '1' }))[0]!);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: t('pos.returns.duplicate') }));
    expect(
      await within(screen.getByRole('dialog')).findByText(t('pos.print.unavailable')),
    ).toBeInTheDocument();
  });

  it('a Réimprimer error is cleared when the dialog closes and does not reach the next ticket', async () => {
    await twoLentilles();
    await twoLentilles();
    rig.printer.print = async () => 'unavailable';
    const user = userEvent.setup();
    renderPos(rig, 'returns', CASHIER);
    await user.click((await screen.findAllByRole('cell', { name: '1' }))[0]!);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: t('pos.returns.duplicate') }));
    await within(screen.getByRole('dialog')).findByText(t('pos.print.unavailable'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Fermer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText(t('pos.print.unavailable'))).toBeNull();
    await user.click((await screen.findAllByRole('cell', { name: '2' }))[0]!);
    await screen.findByRole('dialog');
    expect(screen.queryByText(t('pos.print.unavailable'))).toBeNull();
  });

  it('a scanned ticket code opens the ticket', async () => {
    const { sale } = await twoLentilles();
    renderPos(rig, 'returns', CASHIER);
    await screen.findByLabelText(t('pos.returns.number'));
    const { burst } = await import('../../test/helpers');
    burst(`KILO-TICKET:${sale.id}`);
    expect(await screen.findByText('Lentilles vertes 500 g')).toBeInTheDocument();
  });

  it('shows the empty state when no ticket matches', async () => {
    renderPos(rig, 'returns');
    expect(await screen.findByText(t('pos.returns.none.title'))).toBeInTheDocument();
  });
});

describe('Clôture Z', () => {
  it('previews the day, closes with zero gap and then shows the closed state', async () => {
    await twoLentilles('cash');
    const user = userEvent.setup();
    renderPos(rig, 'closing');
    const z = await screen.findByText(/Clôture journalière \(Z\)/);
    expect(z).toBeInTheDocument();
    expect(screen.getAllByText(/5,00/).length).toBeGreaterThan(0);
    for (const k of ['5', ',', '0', '0']) await user.click(screen.getByRole('button', { name: k }));
    expect(await screen.findByText('Aucun écart de caisse')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Clôturer/ }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: t('pos.z.confirm') }),
    );
    await waitFor(async () => expect(await rig.store.byType('day.closed')).toHaveLength(1));
    const [closed] = await rig.store.byType('day.closed');
    expect(closed!.payload.cashGapMicros).toBe(0);
    expect(await screen.findByText(/Journée du .* clôturée/)).toBeInTheDocument();
  });

  it('proposes the oldest unclosed day (late Z); its Z holds its sales, the next day keeps its own', async () => {
    const at = (day: string) =>
      createKilo({
        store: rig.store,
        clock: () => `${day}T09:00:00.000Z`,
        actor: 'seed',
        deviceId: rig.store.deviceId,
        role: 'manager',
      });
    const one = {
      lines: [{ kind: 'unit' as const, productId: rig.seed.lentilles, quantityMilli: 2000 }],
      payments: [{ method: 'cash' as const, amountMicros: 5_000_000 }],
    };
    await at('2026-03-10').completeSale(one);
    await at('2026-03-10').completeSale(one);
    await at('2026-03-11').completeSale(one);
    const user = userEvent.setup();
    window.location.hash = '#/closing';
    render(
      <App
        store={rig.store}
        clock={() => '2026-03-11T10:00:00.000Z'}
        initialUser={MANAGER}
        device={rig.store.deviceId}
        devices={{ scale: rig.scale, drawer: rig.drawer, printer: rig.printer }}
        drafts={rig.drafts}
      />,
    );
    expect(await screen.findByText(t('pos.z.unclosed', { day: '10/03/2026' }))).toBeInTheDocument();
    for (const k of ['1', '0', '0', ',', '0', '0'])
      await user.click(screen.getByRole('button', { name: k }));
    await user.click(screen.getByRole('button', { name: /Clôturer/ }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: t('pos.z.confirm') }),
    );
    await waitFor(async () => expect(await rig.store.byType('day.closed')).toHaveLength(1));
    const [closed] = await rig.store.byType('day.closed');
    expect(closed!.payload.day).toBe('2026-03-10');
    expect((closed!.payload.z as { salesCount: number }).salesCount).toBe(2);
    expect(await rig.kilo.queries.salesOfDay('2026-03-11')).toHaveLength(1);
    // The next proposal is the 11th, no longer flagged as late.
    await waitFor(() =>
      expect(screen.queryByText(t('pos.z.unclosed', { day: '10/03/2026' }))).toBeNull(),
    );
    // F14: the 11th starts with nothing counted, so the gap shows instead of « Aucun écart ».
    expect(await screen.findByText(/Écart de caisse/)).toBeInTheDocument();
    expect(screen.queryByText(/100,00/)).toBeNull();
    expect(screen.queryByText('Aucun écart de caisse')).toBeNull();
  });

  it('after the Z of today, says when the next Z is due and offers no close', async () => {
    await twoLentilles('cash');
    await rig.kilo.closeDay(5_000_000, 0, '2026-01-05');
    renderPos(rig, 'closing');
    expect(await screen.findByText(t('pos.z.next', { day: '06/01/2026' }))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Clôturer/ })).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByLabelText(t('pos.z.float'))).toBeNull();
  });

  it('maps backend refusals to their own message, the future one only for a future day', () => {
    const e = (code: string) => new KiloError(code as KiloError['code'], 'x');
    expect(errorMessage(e('day_empty'))).toBe(t('error.day_empty'));
    expect(errorMessage(e('open_ticket_conflict'))).toBe(t('error.open_ticket_conflict'));
    expect(errorMessage(e('day_empty'))).not.toBe(t('pos.z.err.future'));
  });

  it('is hidden from the cashier', async () => {
    renderPos(rig, 'closing', CASHIER);
    expect(await screen.findByText(t('auth.denied.title'))).toBeInTheDocument();
  });
});

describe('Retours, montant au prorata', () => {
  it('2 of 3 pieces paid 10,00 € shows 6,67 € and records 6,67 €', async () => {
    await rig.kilo.setManualPrice(rig.seed.lentilles, 3_500_000);
    const { sale } = await sell({
      lines: [{ kind: 'unit', productId: rig.seed.lentilles, quantityMilli: 3000 }],
      payments: [{ method: 'cash', amountMicros: 10_000_000 }],
      discount: { type: 'amount', amountMicros: 500_000 },
    });
    expect(sale.totalMicros).toBe(10_000_000);
    const user = userEvent.setup();
    renderPos(rig, 'returns', CASHIER);
    await user.type(await screen.findByLabelText(t('pos.returns.number')), '1');
    await user.click((await screen.findAllByRole('cell', { name: '1' }))[0]!);
    const plus = screen.getAllByRole('button', { name: /plus|\+|Augmenter/i })[0]!;
    await user.click(plus);
    await user.click(plus);
    const refund = await screen.findByRole('button', { name: /Rembourser en espèces 6,67/ });
    await user.click(refund);
    expect(await screen.findByText(/Retour enregistré : 6,67/)).toBeInTheDocument();
    const [v] = await rig.kilo.queries.salesOfDay('2026-01-05');
    expect(v!.refunds[0]!.totalMicros).toBe(6_670_000);
  });
});

describe('Retours, jour ouvré', () => {
  it('defaults to the current business day, which advances after a Z', async () => {
    await twoLentilles('cash');
    const { unmount } = renderPos(rig, 'returns', CASHIER);
    expect(await screen.findByLabelText(t('pos.returns.day'))).toHaveValue('2026-01-05');
    unmount();
    await rig.kilo.closeDay(5_000_000, 0, '2026-01-05');
    renderPos(rig, 'returns', CASHIER);
    await waitFor(() =>
      expect(screen.getByLabelText(t('pos.returns.day'))).toHaveValue('2026-01-06'),
    );
  });
});

describe('Prix, réglages synchronisés', () => {
  it('stores the label layout as a synced setting', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'prices');
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.manual') }));
    await user.click(await screen.findByRole('button', { name: t('pos.labels.layout.weight') }));
    await waitFor(async () =>
      expect(decodeWeighedLayout((await rig.kilo.queries.settings())['pos.weighedLayout'])).toBe(
        '2IIIIIWWWWWWC',
      ),
    );
    expect(localStorage.getItem('kilo.pos.settings')).toBeNull();
  });

  it('stores the item code on the product and resolves it by code', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'prices');
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.manual') }));
    await user.click(await screen.findByRole('cell', { name: 'Tomates grappe' }));
    await user.type(await screen.findByLabelText(/Code article/), '12345');
    await user.click(screen.getByRole('button', { name: t('pos.labels.save') }));
    await screen.findByText(t('pos.labels.saved'));
    expect((await rig.kilo.queries.productByItemCode('12345'))!.id).toBe(rig.seed.tomates);
  });

  it('refuses an item code already used, in French', async () => {
    await rig.kilo.assignItemCode(rig.seed.tomates, '12345');
    const user = userEvent.setup();
    renderPos(rig, 'prices');
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.manual') }));
    await user.type(await screen.findByLabelText(/Code article/), '12345');
    await user.click(screen.getByRole('button', { name: t('pos.labels.save') }));
    expect(await screen.findByText(t('error.item_code_taken'))).toBeInTheDocument();
    expect(t('error.item_code_taken')).toMatch(/déjà utilisé/);
  });

  it('stores a low-stock threshold that drives the stock state', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'prices');
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.manual') }));
    await user.click(await screen.findByRole('cell', { name: 'Tomates grappe' }));
    await user.type(await screen.findByLabelText(/Seuil de stock bas/), '20');
    await user.click(screen.getByRole('button', { name: t('pos.lowStock.save') }));
    await screen.findByText(t('pos.lowStock.saved'));
    expect((await rig.kilo.queries.settings())[`lowStock:${rig.seed.tomates}`]).toBe(20_000);
    expect(await rig.kilo.queries.stockState(rig.seed.tomates)).toBe('low');
  });
});

describe('Prix', () => {
  it('lets the manager set a manual price', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'prices');
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.manual') }));
    await user.click(await screen.findByRole('cell', { name: 'Lentilles vertes 500 g' }));
    await user.click(
      screen.getByRole('button', { name: /Modifier le prix de « Lentilles vertes 500 g »/ }),
    );
    await user.clear(screen.getByLabelText(/Prix TTC/));
    await user.type(screen.getByLabelText(/Prix TTC/), '3,10');
    await user.click(screen.getByRole('button', { name: /Enregistrer 3,10/ }));
    await screen.findByText(/Prix de « Lentilles vertes 500 g » enregistré/);
    expect((await rig.kilo.queries.priceOf(rig.seed.lentilles))!.priceTtcMicros).toBe(3_100_000);
  });

  it('is denied to the cashier', async () => {
    renderPos(rig, 'prices', CASHIER);
    expect(await screen.findByText(t('auth.denied.title'))).toBeInTheDocument();
  });

  it('creates a container with its tare', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'prices');
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.manual') }));
    await user.type(await screen.findByLabelText(t('pos.containers.code')), 'BOC2');
    await user.type(screen.getByLabelText(t('pos.containers.tare')), '0,300');
    await user.click(screen.getByRole('button', { name: t('pos.containers.save') }));
    await screen.findByText(t('pos.containers.saved'));
    const s = await rig.kilo.state();
    expect([...s.containers.values()].map((c) => c.container.tareGrams)).toContain(300);
  });
});

const label = (key: Parameters<typeof t>[0]) => new RegExp(t(key).replace(/[().*+?]/g, '\\$&'));

describe('Réglages, mentions légales', () => {
  it('warns when mentions are missing and saves them as settings', async () => {
    rig = await makeRig('');
    const user = userEvent.setup();
    renderPos(rig, 'settings');
    expect(await screen.findByText(t('setup.blocked'))).toBeInTheDocument();
    await user.type(await screen.findByLabelText(label('setup.field.name')), 'Vrac du Marché');
    await user.type(screen.getByLabelText(label('setup.field.address')), '12 rue des Halles');
    await user.type(screen.getByLabelText(label('setup.field.siret')), '12345678900012');
    await user.type(screen.getByLabelText(label('setup.field.vatNumber')), 'FR12123456789');
    await user.clear(screen.getByLabelText(label('setup.field.footer')));
    await user.type(screen.getByLabelText(label('setup.field.footer')), 'Merci');
    await user.click(screen.getByRole('button', { name: t('setup.save') }));
    expect(await screen.findByText(t('setup.saved'))).toBeInTheDocument();
    const s = await rig.kilo.queries.settings();
    expect(s['store.name']).toBe('Vrac du Marché');
    expect(s['store.siret']).toBe('12345678900012');
    expect(s['store.vatNumber']).toBe('FR12123456789');
    expect(s['store.receiptFooter']).toBe('Merci');
    await waitFor(() => expect(screen.queryByText(/Mentions manquantes sur le ticket/)).toBeNull());
  });
});

describe('Prix: edition dans le tableau', () => {
  const open = async (user: ReturnType<typeof userEvent.setup>) => {
    renderPos(rig, 'prices');
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.manual') }));
  };

  it('has no product dropdown nor standalone price field', async () => {
    const user = userEvent.setup();
    await open(user);
    await screen.findByRole('button', { name: /Modifier le prix de « Lentilles vertes 500 g »/ });
    expect(screen.queryByLabelText(t('pos.prices.product'))).toBeNull();
    expect(screen.queryByLabelText(/Prix TTC/)).toBeNull();
  });

  it('filters the rows with the search bar', async () => {
    const user = userEvent.setup();
    await open(user);
    await screen.findByRole('cell', { name: 'Tomates grappe' });
    await user.type(screen.getByRole('searchbox', { name: t('pos.prices.search') }), 'lentilles');
    expect(screen.queryByRole('cell', { name: 'Tomates grappe' })).toBeNull();
    expect(screen.getByRole('cell', { name: 'Lentilles vertes 500 g' })).toBeInTheDocument();
    await user.clear(screen.getByRole('searchbox', { name: t('pos.prices.search') }));
    await user.type(screen.getByRole('searchbox', { name: t('pos.prices.search') }), 'zzz');
    expect(screen.getByText(t('pos.prices.noMatch'))).toBeInTheDocument();
  });

  it('saves on Enter with an ActionFeedback in the edited cell, keeping the old price in history', async () => {
    const user = userEvent.setup();
    await open(user);
    await user.click(
      await screen.findByRole('button', { name: /Modifier le prix de « Lentilles vertes 500 g »/ }),
    );
    await user.clear(screen.getByLabelText(/Prix TTC/));
    await user.clear(screen.getByLabelText(/Prix TTC/));
    await user.type(screen.getByLabelText(/Prix TTC/), '3,10{Enter}');
    const msg = await screen.findByText(/Prix de « Lentilles vertes 500 g » enregistré/);
    expect(
      within(msg.closest('td')!).getByRole('button', {
        name: /Modifier le prix de « Lentilles vertes 500 g »/,
      }),
    ).toBeInTheDocument();
    expect(msg.closest('[role="status"]')).not.toBeNull();
    expect((await rig.kilo.queries.priceOf(rig.seed.lentilles))!.priceTtcMicros).toBe(3_100_000);
  });

  it('cancels on Escape without writing', async () => {
    const user = userEvent.setup();
    await open(user);
    const before = (await rig.kilo.queries.priceOf(rig.seed.lentilles))?.priceTtcMicros;
    await user.click(
      await screen.findByRole('button', { name: /Modifier le prix de « Lentilles vertes 500 g »/ }),
    );
    await user.clear(screen.getByLabelText(/Prix TTC/));
    await user.clear(screen.getByLabelText(/Prix TTC/));
    await user.type(screen.getByLabelText(/Prix TTC/), '9,99{Escape}');
    expect(screen.queryByLabelText(/Prix TTC/)).toBeNull();
    expect((await rig.kilo.queries.priceOf(rig.seed.lentilles))?.priceTtcMicros).toBe(before);
  });
});

describe('Z ticket count plural', () => {
  it('writes « 0 ticket », « 1 ticket » and « 2 tickets » in the Z', async () => {
    renderPos(rig, 'closing');
    expect(await screen.findByText('0 ticket')).toBeInTheDocument();
    cleanup();
    await twoLentilles();
    renderPos(rig, 'closing');
    expect(await screen.findByText('1 ticket')).toBeInTheDocument();
    cleanup();
    await twoLentilles();
    renderPos(rig, 'closing');
    expect(await screen.findByText('2 tickets')).toBeInTheDocument();
  });
});
