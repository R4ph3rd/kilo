import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { CASHIER, makeRig, renderPos, weigh, type Rig } from '../../test/pos';

// K-POS-031: register screen pilot fixes (items 1, 3, 4, 5, 6, 7, 8 pins, 17).
let rig: Rig;
beforeEach(async () => {
  rig = await makeRig();
});

const tile = (id: string) => screen.findByTestId(`tile-${id}`);
const pay = () => screen.getByRole('button', { name: /^Encaisser/ });

describe('pinned edit icon button (item 1)', () => {
  it('is an icon button in the Catalogue tab that toggles pinned edit mode', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    await user.click(screen.getByRole('tab', { name: t('pos.zone.catalogue') }));
    expect(screen.queryByRole('switch', { name: t('pos.pin.edit') })).toBeNull();
    const button = screen.getByRole('button', { name: t('pos.pin.edit') });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    await user.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await user.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it('is absent for a cashier', async () => {
    renderPos(rig, 'sale', CASHIER);
    await screen.findByTestId('catalogue-grid');
    expect(screen.queryByRole('button', { name: t('pos.pin.edit') })).toBeNull();
  });
});

describe('search and quantity (items 3, 4)', () => {
  it('uses a full width search field and has no unit-count selector', async () => {
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    const search = screen.getByPlaceholderText(t('pos.search'));
    expect(search.closest('.kl-search')).toHaveClass('kl-search--full');
    expect(screen.queryByRole('group', { name: t('pos.qty') })).toBeNull();
    expect(screen.queryByText(t('pos.qty'))).toBeNull();
  });
});

describe('ticket lines (items 5, 6, 7)', () => {
  it('shows the quantity pill and the French line count', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    const panel = () => within(screen.getByTestId('ticket-panel'));
    await screen.findByTestId('catalogue-grid');
    expect(panel().getByText('0 ligne')).toBeInTheDocument();
    await user.click(await tile(rig.seed.lentilles));
    expect(panel().getByText('1 ligne')).toBeInTheDocument();
    expect(panel().getByText('×1')).toBeInTheDocument();
    await user.click(await tile(rig.seed.lentilles));
    expect(panel().getByText('×2')).toBeInTheDocument();
    await user.click(await tile(rig.seed.tomates));
    weigh(rig, 742);
    await user.click(
      within(await screen.findByTestId('weigh-panel')).getByRole('button', { name: /Ajouter/ }),
    );
    expect(panel().getByText('2 lignes')).toBeInTheDocument();
    expect(panel().getByText('0,742 kg')).toBeInTheDocument();
  });
});

describe('typed weight (item 2)', () => {
  const openWeigh = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await tile(rig.seed.tomates));
    return screen.findByTestId('weigh-panel');
  };

  it('trial store: double-click on the weight types it, the line is marked and provisional', async () => {
    const user = userEvent.setup();
    await rig.kilo.setSetting('store.trial', 'pilot');
    renderPos(rig, 'sale');
    const panel = await openWeigh(user);
    await waitFor(() =>
      expect(within(panel).getByRole('button', { name: t('pos.weigh.manual.open') })).toBeVisible(),
    );
    await user.dblClick(panel.querySelector('output') as HTMLElement);
    await user.type(within(panel).getByLabelText(t('pos.weigh.manual.field')), '0,742');
    expect(within(panel).getByTestId('provisional-m72')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: t('pos.weigh.manual.add') }));
    const ticket = within(screen.getByTestId('ticket-panel'));
    expect(ticket.getByText(t('pos.line.manualWeight'))).toBeInTheDocument();
    expect(ticket.getAllByText(/0,742/).length).toBeGreaterThan(0);
    expect(screen.getByTestId('provisional-m72')).toBeInTheDocument();
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await screen.findByText(/validé/);
    const [v] = await rig.kilo.queries.salesOfDay('2026-01-05');
    expect(v!.sale.lines[0]!.grossGrams).toBe(742);
    expect(v!.sale.lines[0]!.weightSource).toBe('manual');
  });

  it('trial store: the button is a keyboard alternative to the double-click', async () => {
    const user = userEvent.setup();
    await rig.kilo.setSetting('store.trial', 'pilot');
    renderPos(rig, 'sale');
    const panel = await openWeigh(user);
    const open = await within(panel).findByRole('button', { name: t('pos.weigh.manual.open') });
    open.focus();
    await user.keyboard('{Enter}');
    await user.type(within(panel).getByLabelText(t('pos.weigh.manual.field')), '1,5{Enter}');
    expect(
      within(screen.getByTestId('ticket-panel')).getByText(t('pos.line.manualWeight')),
    ).toBeInTheDocument();
  });

  it('outside a trial store: double-click does nothing and no typing control exists', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    const panel = await openWeigh(user);
    await user.dblClick(panel.querySelector('output') as HTMLElement);
    expect(within(panel).queryByLabelText(t('pos.weigh.manual.field'))).toBeNull();
    expect(within(panel).queryByRole('button', { name: t('pos.weigh.manual.open') })).toBeNull();
    expect(screen.queryByTestId('provisional-m72')).toBeNull();
  });

  it('a scale reading stays unmodified next to the typed weight', async () => {
    const user = userEvent.setup();
    await rig.kilo.setSetting('store.trial', 'pilot');
    renderPos(rig, 'sale');
    const panel = await openWeigh(user);
    weigh(rig, 742);
    await user.click(
      await within(panel).findByRole('button', { name: t('pos.weigh.manual.open') }),
    );
    expect(within(panel).getAllByText(/0,742/).length).toBeGreaterThan(0);
  });
});

describe('discount presets (item 8)', () => {
  it('shows the store presets and the ticket keeps the preset label', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await user.click(screen.getByRole('button', { name: /^Remise$/ }));
    const dialog = await screen.findByRole('dialog');
    const chips = within(dialog).getByRole('group', { name: 'Remises prédéfinies' });
    await user.click(within(chips).getByRole('button', { name: 'Anti-gaspi' }));
    await user.click(within(dialog).getByRole('button', { name: /^Appliquer/ }));
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await screen.findByText(/validé/);
    const [v] = await rig.kilo.queries.salesOfDay('2026-01-05');
    expect(v!.sale.discounts).toEqual([
      expect.objectContaining({ scope: 'ticket', type: 'percent', bps: 5000, label: 'Anti-gaspi' }),
    ]);
    expect(v!.sale.totalMicros).toBe(1_250_000);
  });

  it('a typed discount carries no label', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await user.click(screen.getByRole('button', { name: /^Remise$/ }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: '1' }));
    await user.click(within(dialog).getByRole('button', { name: '0' }));
    await user.click(within(dialog).getByRole('button', { name: /^Appliquer/ }));
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await screen.findByText(/validé/);
    const [v] = await rig.kilo.queries.salesOfDay('2026-01-05');
    expect(v!.sale.discounts?.[0]?.label).toBeUndefined();
  });
});

describe('action feedback (item 17)', () => {
  it('confirms a sale next to the controls and removes it by itself', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    const feedback = await screen.findByTestId('sale-feedback');
    expect(feedback).toHaveAttribute('role', 'status');
    await waitFor(() => expect(feedback).toHaveTextContent(/Ticket n° 1 validé/));
    await waitFor(() => expect(feedback).not.toHaveTextContent(/validé/), { timeout: 4000 });
  });
});
