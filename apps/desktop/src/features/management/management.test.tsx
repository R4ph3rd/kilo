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

  const valueField = () => screen.getByLabelText(t('management.presets.value.percent'));
  const validate = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: /^Valider/ }));
  const mode = (v: string) =>
    userEvent.selectOptions(screen.getByLabelText(t('management.presets.mode')), v);

  it('has no heading repeating the section title and no up/down buttons', async () => {
    renderApp(makeStore(), 'management');
    await screen.findByText('Anti-gaspi');
    expect(screen.queryByRole('heading', { name: t('management.presets.title') })).not.toBeNull();
    expect(screen.getAllByText(t('management.presets.title'))).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Monter|Descendre/ })).toBeNull();
  });

  it('uses the outlined danger variant for Supprimer', async () => {
    renderApp(makeStore(), 'management');
    await screen.findByText('Anti-gaspi');
    const del = screen.getByRole('button', {
      name: t('management.presets.remove', { name: 'Anti-gaspi' }),
    });
    expect(del).toHaveClass('kl-btn--danger-outline');
    expect(del).toHaveClass('kl-btn--sm');
  });

  it('edits a row in place, validates, and Escape leaves without saving', async () => {
    const user = userEvent.setup();
    renderApp(makeStore(), 'management');
    await screen.findByText('Anti-gaspi');
    const edit = (n: string) =>
      user.click(screen.getByRole('button', { name: t('management.presets.edit', { name: n }) }));
    await edit('Offre de la semaine');
    expect(screen.queryByRole('form')).toBeNull();
    await user.clear(valueField());
    await user.type(valueField(), '99{Escape}');
    expect(screen.queryByLabelText(t('management.presets.value.percent'))).toBeNull();
    expect(screen.getByText('−10 %')).toBeInTheDocument();
    await edit('Offre de la semaine');
    await user.clear(valueField());
    await user.type(valueField(), '15');
    await validate(user);
    expect(screen.getByText('−15 %')).toBeInTheDocument();
    expect(screen.queryByLabelText(t('management.presets.value.percent'))).toBeNull();
  });

  it('names the drag handle of an edited row with its label, never [object Object]', async () => {
    const user = userEvent.setup();
    renderApp(makeStore(), 'management');
    await screen.findByText('Anti-gaspi');
    await user.click(
      screen.getByRole('button', { name: t('management.presets.edit', { name: 'Anti-gaspi' }) }),
    );
    const names = screen
      .getAllByRole('button', { name: /^Déplacer la remise/ })
      .map((b) => b.getAttribute('aria-label'));
    expect(names).toContain(t('management.presets.handle', { name: 'Anti-gaspi' }));
    expect(names.join(' ')).not.toContain('[object Object]');
  });

  it('creates a new row in edit mode, validates it, and cancel removes an unsaved row', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    const user = userEvent.setup();
    renderApp(store, 'management');
    await screen.findByText('Anti-gaspi');
    const before = screen.getAllByRole('row').length;

    await user.click(screen.getByRole('button', { name: t('management.presets.add') }));
    expect(screen.getAllByRole('row')).toHaveLength(before + 1);
    expect(screen.getByLabelText(t('management.presets.label'))).toHaveValue('');
    await user.click(screen.getByRole('button', { name: t('common.cancel') }));
    expect(screen.getAllByRole('row')).toHaveLength(before);

    await user.click(screen.getByRole('button', { name: t('management.presets.add') }));
    await user.type(screen.getByLabelText(t('management.presets.label')), 'Fin de marché');
    await user.type(valueField(), '30');
    await validate(user);
    await user.click(screen.getByRole('button', { name: t('management.presets.add') }));
    await user.type(screen.getByLabelText(t('management.presets.label')), 'Panier');
    await mode('amount');
    await user.type(screen.getByLabelText(t('management.presets.value.amount')), '2,50');
    await validate(user);
    expect(rowOf('Panier')).toHaveTextContent('2,50');
    await user.click(
      screen.getByRole('button', { name: t('management.presets.remove', { name: 'Anti-gaspi' }) }),
    );
    await user.click(screen.getByRole('button', { name: t('management.presets.save') }));
    expect(await screen.findByText(t('management.presets.saved'))).toBeInTheDocument();
    const saved = await kilo.queries.discountPresets();
    expect(saved.map((p) => [p.label, p.mode, p.value]).slice(-2)).toEqual([
      ['Fin de marché', 'percent', 3000],
      ['Panier', 'amount', 2_500_000],
    ]);
    expect(saved.some((p) => p.label === 'Anti-gaspi')).toBe(false);
  });

  it('reorders from the keyboard handle and persists the new order', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    const user = userEvent.setup();
    renderApp(store, 'management');
    await screen.findByText('Anti-gaspi');
    const before = (await kilo.queries.discountPresets()).map((p) => p.label);
    const second = before[1]!;
    const handle = screen.getByRole('button', {
      name: t('management.presets.handle', { name: second }),
    });
    handle.focus();
    await user.keyboard(' {ArrowUp} ');
    await user.click(screen.getByRole('button', { name: t('management.presets.save') }));
    expect(await screen.findByText(t('management.presets.saved'))).toBeInTheDocument();
    const after = (await kilo.queries.discountPresets()).map((p) => p.label);
    expect(after.slice(0, 2)).toEqual([second, before[0]]);
  });

  it('refuses invalid entries inline and keeps the list', async () => {
    const user = userEvent.setup();
    renderApp(makeStore(), 'management');
    await screen.findByText('Anti-gaspi');
    await user.click(screen.getByRole('button', { name: t('management.presets.add') }));
    await validate(user);
    expect(await screen.findByText(t('management.presets.err.label'))).toBeInTheDocument();
    await user.type(screen.getByLabelText(t('management.presets.label')), 'X');
    for (const v of ['0', '101']) {
      await user.clear(valueField());
      await user.type(valueField(), v);
      await validate(user);
      expect(await screen.findByText(t('management.presets.err.percent'))).toBeInTheDocument();
    }
    await mode('amount');
    await user.type(screen.getByLabelText(t('management.presets.value.amount')), '-3');
    await validate(user);
    expect(await screen.findByText(t('management.presets.err.amount'))).toBeInTheDocument();
  });
});
