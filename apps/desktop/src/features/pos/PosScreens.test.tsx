import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TicketDraft } from '@kilo/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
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
    await user.click(screen.getByRole('switch', { name: t('pos.returns.restock') }));
    await user.click(screen.getByRole('button', { name: /Carte/ }));
    const plus = screen.getAllByRole('button', { name: /plus|\+|Augmenter/i })[0]!;
    await user.click(plus);
    await user.click(screen.getByRole('button', { name: /Rembourser/ }));
    expect(await screen.findByText(/Retour enregistré : 2,50/)).toBeInTheDocument();
    const [v] = await rig.kilo.queries.salesOfDay('2026-01-05');
    expect(v!.refunds).toHaveLength(1);
    expect(v!.refunds[0]!.method).toBe('card');
    const lines = await rig.kilo.queries.refundableLines(v!.sale.id);
    expect(lines![0]!.remainingQuantity).toBe(1000);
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

  it('is hidden from the cashier', async () => {
    renderPos(rig, 'closing', CASHIER);
    expect(await screen.findByText(t('auth.denied.title'))).toBeInTheDocument();
  });
});

describe('Prix', () => {
  it('lets the manager set a manual price', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'prices');
    await user.selectOptions(
      await screen.findByLabelText(t('pos.prices.product')),
      rig.seed.lentilles,
    );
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
    await user.type(await screen.findByLabelText(t('pos.containers.code')), 'BOC2');
    await user.type(screen.getByLabelText(t('pos.containers.tare')), '0,300');
    await user.click(screen.getByRole('button', { name: t('pos.containers.save') }));
    await screen.findByText(t('pos.containers.saved'));
    const s = await rig.kilo.state();
    expect([...s.containers.values()].map((c) => c.container.tareGrams)).toContain(300);
  });
});
