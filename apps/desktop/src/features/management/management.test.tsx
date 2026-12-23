import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEFAULT_DISCOUNT_PRESETS } from '@kilo/core';
import { describe, expect, it } from 'vitest';
import { canOpen } from '../../app/access';
import { parseHash, ROUTES } from '../../app/router';
import { t } from '../../i18n';
import { makeStore, renderApp, seedKilo } from '../../test/helpers';

const cashier = { id: 'u-c', name: 'Awa', role: 'cashier' as const };

describe('Gestion route and access', () => {
  it('is a route open to the manager only, like Réglages', () => {
    expect(ROUTES).toContain('management');
    expect(parseHash('#/management')).toBe('management');
    expect(canOpen('manager', 'management')).toBe(true);
    expect(canOpen('cashier', 'management')).toBe(false);
    expect(canOpen('receiver', 'management')).toBe(false);
  });

  it('shows Gestion in the side navigation with Caisse dynamique, and Réglages without it', async () => {
    renderApp(makeStore(), 'management');
    expect(await screen.findByText(t('settings.dyn.title'))).toBeInTheDocument();
    const nav = screen.getByRole('navigation');
    expect(within(nav).getByRole('button', { name: t('nav.management') })).toBeInTheDocument();
    await userEvent.click(within(nav).getByRole('button', { name: t('nav.settings') }));
    await screen.findByRole('switch', { name: t('settings.theme.dark') });
    expect(screen.queryByText(t('settings.dyn.title'))).toBeNull();
  });

  it('denies a cashier', async () => {
    renderApp(makeStore(), 'management', undefined, cashier);
    await screen.findByRole('heading', { name: t('auth.denied.title') });
    expect(screen.queryByText(t('management.presets.title'))).toBeNull();
  });
});

describe('Remises prédéfinies', () => {
  const rowOf = (name: string) => screen.getByRole('row', { name: new RegExp(name) });

  it('shows the defaults when none were saved', async () => {
    renderApp(makeStore(), 'management');
    for (const p of DEFAULT_DISCOUNT_PRESETS)
      expect(await screen.findByText(p.label)).toBeInTheDocument();
    expect(screen.getByText('−50 %')).toBeInTheDocument();
    expect(screen.getByText('−10 %')).toBeInTheDocument();
  });

  it('adds, edits, reorders and deletes, then saves and reads back', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    const user = userEvent.setup();
    renderApp(store, 'management');
    await screen.findByText('Anti-gaspi');

    // add a percent preset
    await user.click(screen.getByRole('button', { name: t('management.presets.add') }));
    await user.type(screen.getByLabelText(t('management.presets.label')), 'Fin de marché');
    await user.type(screen.getByLabelText(t('management.presets.value.percent')), '30');
    await user.click(screen.getByRole('button', { name: t('management.presets.apply') }));
    // add an amount preset
    await user.click(screen.getByRole('button', { name: t('management.presets.add') }));
    await user.type(screen.getByLabelText(t('management.presets.label')), 'Panier');
    await user.click(screen.getByRole('button', { name: t('management.presets.mode.amount') }));
    await user.type(screen.getByLabelText(t('management.presets.value.amount')), '2,50');
    await user.click(screen.getByRole('button', { name: t('management.presets.apply') }));
    // edit the weekly offer to 15 %
    await user.click(
      screen.getByRole('button', {
        name: t('management.presets.edit', { name: 'Offre de la semaine' }),
      }),
    );
    const pct = screen.getByLabelText(t('management.presets.value.percent'));
    await user.clear(pct);
    await user.type(pct, '15');
    await user.click(screen.getByRole('button', { name: t('management.presets.apply') }));
    // move « Fin de marché » to the top, delete Anti-gaspi
    await user.click(
      screen.getByRole('button', { name: t('management.presets.up', { name: 'Fin de marché' }) }),
    );
    await user.click(
      screen.getByRole('button', { name: t('management.presets.up', { name: 'Fin de marché' }) }),
    );
    await user.click(
      screen.getByRole('button', { name: t('management.presets.remove', { name: 'Anti-gaspi' }) }),
    );
    expect(rowOf('Panier')).toHaveTextContent('2,50');

    await user.click(screen.getByRole('button', { name: t('management.presets.save') }));
    expect(await screen.findByText(t('management.presets.saved'))).toBeInTheDocument();

    const saved = await kilo.queries.discountPresets();
    expect(saved.map((p) => [p.label, p.mode, p.value])).toEqual([
      ['Fin de marché', 'percent', 3000],
      ['Offre de la semaine', 'percent', 1500],
      ['Panier', 'amount', 2_500_000],
    ]);
  });

  it('refuses invalid entries inline and keeps the list', async () => {
    const user = userEvent.setup();
    renderApp(makeStore(), 'management');
    await screen.findByText('Anti-gaspi');
    await user.click(screen.getByRole('button', { name: t('management.presets.add') }));
    const apply = () =>
      user.click(screen.getByRole('button', { name: t('management.presets.apply') }));
    await apply();
    expect(await screen.findByText(t('management.presets.err.label'))).toBeInTheDocument();
    await user.type(screen.getByLabelText(t('management.presets.label')), 'X');
    for (const v of ['0', '101']) {
      const f = screen.getByLabelText(t('management.presets.value.percent'));
      await user.clear(f);
      await user.type(f, v);
      await apply();
      expect(await screen.findByText(t('management.presets.err.percent'))).toBeInTheDocument();
    }
    await user.click(screen.getByRole('button', { name: t('management.presets.mode.amount') }));
    await user.type(screen.getByLabelText(t('management.presets.value.amount')), '-3');
    await apply();
    expect(await screen.findByText(t('management.presets.err.amount'))).toBeInTheDocument();
    expect(screen.queryByText('X')).toBeNull();
  });
});

describe('Sacs de pesée', () => {
  it('shows the default bag tares and saves new ones with a feedback', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    const user = userEvent.setup();
    renderApp(store, 'management');
    const kraft = await screen.findByLabelText(t('management.bags.kraft'));
    expect(kraft).toHaveValue('8');
    expect(screen.getByLabelText(t('management.bags.plastic'))).toHaveValue('3');
    expect(screen.getByTestId('provisional-m816')).toBeInTheDocument();
    await user.clear(kraft);
    await user.type(kraft, '12');
    await user.click(screen.getByRole('button', { name: t('management.bags.save') }));
    expect(await screen.findByText(t('management.bags.saved'))).toBeInTheDocument();
    expect(await kilo.queries.bagTares()).toEqual({ kraftGrams: 12, plasticGrams: 3 });
  });

  it('refuses a value above 200 g', async () => {
    const user = userEvent.setup();
    renderApp(makeStore(), 'management');
    const plastic = await screen.findByLabelText(t('management.bags.plastic'));
    await user.clear(plastic);
    await user.type(plastic, '250');
    expect(screen.getByRole('button', { name: t('management.bags.save') })).toBeDisabled();
  });
});
