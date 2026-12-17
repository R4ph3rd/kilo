import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { CASHIER, makeRig, renderPos, type Rig } from '../../test/pos';

// K-POS-032: fluid catalogue grids, typed weight via the readout prop, row labels, feedback.
let rig: Rig;
beforeEach(async () => {
  rig = await makeRig();
});

describe('catalogue grids fill the width (item 19)', () => {
  it('catalogue, pinned and dynamic zones are fluid tile grids', async () => {
    renderPos(rig, 'sale');
    const grid = await screen.findByTestId('catalogue-grid');
    expect(grid.className).toMatch(/kl-grid/);
    const tiles = grid.querySelectorAll('[data-testid^="tile-"]');
    expect(tiles.length).toBeGreaterThan(0);
    for (const el of tiles) expect(el.className).toMatch(/fluid/);
    for (const zone of ['dynamic-slot', 'pinned-zone']) {
      const z = screen.getByTestId(zone);
      for (const el of z.querySelectorAll('[data-stock]')) expect(el.className).toMatch(/fluid/);
    }
  });
});

describe('typed weight through the readout (item 3)', () => {
  it('weight value is a button only in a trial store and opens the typing field', async () => {
    const user = userEvent.setup();
    await rig.kilo.setSetting('store.trial', 'pilot');
    renderPos(rig, 'sale');
    await user.click(await screen.findByTestId(`tile-${rig.seed.tomates}`));
    const panel = await screen.findByTestId('weigh-panel');
    const out = panel.querySelector('output') as HTMLElement;
    expect(out).toHaveAttribute('role', 'button');
    out.focus();
    await user.keyboard('{Enter}');
    expect(within(panel).getByLabelText(t('pos.weigh.manual.field'))).toBeInTheDocument();
  });

  it('is not focusable outside a trial store', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await screen.findByTestId(`tile-${rig.seed.tomates}`));
    const panel = await screen.findByTestId('weigh-panel');
    expect(panel.querySelector('output')).not.toHaveAttribute('role', 'button');
  });
});

describe('row keyboard access (item 3 of the brief)', () => {
  it('prices rows carry a label and open on Enter', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'prices');
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.manual') }));
    const row = await screen.findByRole('row', {
      name: t('pos.prices.row', { name: 'Lentilles vertes 500 g' }),
    });
    expect(row).toHaveAttribute('tabindex', '0');
    row.focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('button', { name: /Modifier le prix de « Lentilles vertes 500 g »/ });
  });

  it('returns rows are labelled', async () => {
    await rig.kilo.completeSale({
      lines: [{ kind: 'unit', productId: rig.seed.lentilles, quantityMilli: 2000 }],
      payments: [{ method: 'cash', amountMicros: 5_000_000 }],
    });
    renderPos(rig, 'returns', CASHIER);
    const rows = await screen.findAllByRole('row', { name: /^Ticket n° / });
    expect(rows[0]).toHaveAttribute('tabindex', '0');
  });
});

describe('Z closing feedback (item 17)', () => {
  it('confirms as an ActionFeedback, not a Toast', async () => {
    await rig.kilo.completeSale({
      lines: [{ kind: 'unit', productId: rig.seed.lentilles, quantityMilli: 2000 }],
      payments: [{ method: 'cash', amountMicros: 5_000_000 }],
    });
    const user = userEvent.setup();
    renderPos(rig, 'closing');
    await screen.findByText(/Clôture journalière \(Z\)/);
    await user.click(await screen.findByRole('button', { name: /Clôturer/ }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: t('pos.z.confirm') }),
    );
    const fb = await screen.findByTestId('closing-feedback');
    await waitFor(() => expect(fb).toHaveTextContent(/Clôture Z du .* enregistrée/));
    expect(fb).toHaveAttribute('role', 'status');
  });
});

describe('held tickets dialog (info)', () => {
  it('has a single close button', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await screen.findByRole('button', { name: t('pos.held.open', { count: 0 }) }));
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).queryByRole('button', { name: /Annuler$/ })).toBeNull();
    expect(within(dlg).getByRole('button', { name: t('pos.held.close') })).toBeInTheDocument();
  });
});
