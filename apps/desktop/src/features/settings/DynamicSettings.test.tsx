import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEFAULT_DYNAMIC_PARAMS } from '@kilo/core';
import { createKilo, dynamicParamsOf, type MemoryEventStore } from '@kilo/db';
import { describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { seedDelivered } from '../../test/delivered';
import { CLOCK, makeStore, renderApp, seedKilo } from '../../test/helpers';
import { decimalToPercent, percentToDecimal } from './dynamicParams';

const managerKilo = (store: MemoryEventStore) =>
  createKilo({ store, clock: CLOCK, actor: 'seed', role: 'manager' });

const fieldOf = (label: string) => screen.findByLabelText(label);

describe('percent helpers', () => {
  it('round-trips without floats', () => {
    expect(decimalToPercent('0.5')).toBe('50');
    expect(decimalToPercent('0.125')).toBe('12,5');
    expect(decimalToPercent('1')).toBe('100');
    expect(percentToDecimal('12,5')).toBe('0.125');
    expect(percentToDecimal('50')).toBe('0.5');
    expect(percentToDecimal('100')).toBe('1');
    expect(percentToDecimal('0')).toBe('0');
  });
});

describe('Caisse dynamique settings', () => {
  it('shows the defaults and saves valid parameters, then recomputes the grid', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    const user = userEvent.setup();
    renderApp(store, 'management');
    expect(await fieldOf(t('settings.dyn.weights.pop'))).toHaveValue('50');
    await user.clear(await fieldOf(t('settings.dyn.zoneSize')));
    await user.type(await fieldOf(t('settings.dyn.zoneSize')), '14');
    await user.clear(await fieldOf(t('settings.dyn.arrival')));
    await user.type(await fieldOf(t('settings.dyn.arrival')), '48');
    await user.click(screen.getByRole('button', { name: t('settings.dyn.save') }));
    expect(await screen.findByText(t('settings.dyn.done.saved'))).toBeInTheDocument();
    const params = dynamicParamsOf(await kilo.state());
    expect(params.zoneSize).toBe(14);
    expect(params.arrivalWindowHours).toBe('48');
    await waitFor(async () =>
      expect((await store.all()).some((e) => e.type === 'grid.computed')).toBe(true),
    );
  });

  it('refuses invalid parameters and states the way out', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    const user = userEvent.setup();
    renderApp(store, 'management');
    await user.clear(await fieldOf(t('settings.dyn.zoneSize')));
    await user.type(await fieldOf(t('settings.dyn.zoneSize')), '30');
    await user.clear(await fieldOf(t('settings.dyn.clearance.fresh')));
    await user.type(await fieldOf(t('settings.dyn.clearance.fresh')), '0');
    await user.click(screen.getByRole('button', { name: t('settings.dyn.save') }));
    expect(await screen.findByText(t('settings.dyn.err.zoneSize'))).toBeInTheDocument();
    expect(screen.getByText(t('settings.dyn.err.fresh'))).toBeInTheDocument();
    expect(dynamicParamsOf(await kilo.state())).toEqual(DEFAULT_DYNAMIC_PARAMS);
  });

  it('warns, without refusing, when the weights do not add up to 100 %', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    const user = userEvent.setup();
    renderApp(store, 'management');
    await screen.findByLabelText(t('settings.dyn.weights.pop'));
    expect(screen.queryByText(t('settings.dyn.weights.warn'))).toBeNull();
    await user.clear(await fieldOf(t('settings.dyn.weights.pop')));
    await user.type(await fieldOf(t('settings.dyn.weights.pop')), '60');
    expect(screen.getByText(t('settings.dyn.weights.warn'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('settings.dyn.save') }));
    expect(await screen.findByText(t('settings.dyn.done.saved'))).toBeInTheDocument();
    expect(dynamicParamsOf(await kilo.state()).weights.pop).toBe('0.6');
  });

  it('warns when every weight is zero', async () => {
    renderApp(makeStore(), 'management');
    for (const k of ['pop', 'arr', 'clr'] as const) {
      fireEvent.change(await fieldOf(t(`settings.dyn.weights.${k}`)), { target: { value: '0' } });
    }
    expect(screen.getByText(t('settings.dyn.weights.warn'))).toBeInTheDocument();
  });

  it('restores the defaults after confirmation', async () => {
    const store = makeStore();
    const kilo = managerKilo(store);
    await kilo.saveDynamicParams({ ...DEFAULT_DYNAMIC_PARAMS, zoneSize: 13 });
    const user = userEvent.setup();
    renderApp(store, 'management');
    expect(await fieldOf(t('settings.dyn.zoneSize'))).toHaveValue('13');
    await user.click(screen.getByRole('button', { name: t('settings.dyn.reset') }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: t('settings.dyn.reset.confirm') }));
    expect(await screen.findByText(t('settings.dyn.done.reset'))).toBeInTheDocument();
    expect(dynamicParamsOf(await kilo.state())).toEqual(DEFAULT_DYNAMIC_PARAMS);
  });

  it('does not render for a cashier', async () => {
    renderApp(makeStore(), 'management', undefined, { id: 'u-c', name: 'Awa', role: 'cashier' });
    await screen.findByRole('heading', { name: t('auth.denied.title') });
    expect(screen.queryByText(t('settings.dyn.title'))).toBeNull();
  });
});

describe('Seuil de stock bas', () => {
  it('saves a threshold in grams for a kg product and clears it when empty', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    await seedDelivered(kilo);
    const user = userEvent.setup();
    renderApp(store, 'stock');
    await user.click(
      await screen.findByRole('button', {
        name: t('stock.settings.open', { product: 'Lentilles vertes 500 g' }),
      }),
    );
    let dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText(t('product.lowStock')), '3');
    await user.click(dialog.getByRole('button', { name: t('product.lowStock.confirm') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const [p] = await kilo.queries.stockByProduct();
    // Piece product: units become milli-units.
    expect((await kilo.state()).products.get(p!.productId)?.lowStockThreshold).toBe(3000);

    await user.click(
      await screen.findByRole('button', {
        name: t('stock.settings.open', { product: 'Lentilles vertes 500 g' }),
      }),
    );
    dialog = within(screen.getByRole('dialog'));
    const input = dialog.getByLabelText(t('product.lowStock'));
    expect(input).toHaveValue('3');
    await user.clear(input);
    await user.click(dialog.getByRole('button', { name: t('product.lowStock.confirm') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await kilo.state()).products.get(p!.productId)?.lowStockThreshold ?? null).toBeNull();
  });

  it('refuses a threshold that is not a whole number', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'stock');
    await user.click(
      await screen.findByRole('button', {
        name: t('stock.settings.open', { product: 'Lentilles vertes 500 g' }),
      }),
    );
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText(t('product.lowStock')), 'abc');
    await user.click(dialog.getByRole('button', { name: t('product.lowStock.confirm') }));
    expect(await dialog.findByText(t('receiving.product.err.lowStock'))).toBeInTheDocument();
  });

  it('gives every control an explanatory accessible description', async () => {
    renderApp(makeStore(), 'management');
    const labels = [
      'settings.dyn.weights.pop',
      'settings.dyn.weights.arr',
      'settings.dyn.weights.clr',
      'settings.dyn.zoneSize',
      'settings.dyn.clearance.fresh',
      'settings.dyn.clearance.dry',
      'settings.dyn.cover',
      'settings.dyn.arrival',
    ] as const;
    for (const key of labels) {
      const el = await fieldOf(t(key));
      const ids = (el.getAttribute('aria-describedby') ?? '').split(' ');
      const text = ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
      expect(text.length).toBeGreaterThan(20);
    }
    for (const [name, help] of [
      ['settings.dyn.save', 'settings.dyn.help.save'],
      ['settings.dyn.reset', 'settings.dyn.help.reset'],
    ] as const) {
      const btn = screen.getByRole('button', { name: t(name) });
      expect(btn).toHaveAccessibleDescription(t(help));
    }
    expect(document.querySelector('[aria-description]')).toBeNull();
  });
});
