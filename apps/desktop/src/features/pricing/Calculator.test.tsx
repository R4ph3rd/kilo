import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eur } from '@kilo/design-system';
import type { Kilo } from '@kilo/db';
import { App } from '../../App';
import { t } from '../../i18n';
import { CLOCK, MANAGER, makeStore } from '../../test/helpers';
import { managerKilo } from '../../test/pos';

type SetManualPrice = Kilo['setManualPrice'];
const hook = vi.hoisted(() => ({
  calls: [] as Parameters<SetManualPrice>[],
  refuse: null as null | { minimumMicros: number },
}));

vi.mock('@kilo/db', async (importOriginal) => {
  const real = await importOriginal<typeof import('@kilo/db')>();
  return {
    ...real,
    createKilo: (...args: Parameters<typeof real.createKilo>) => {
      const kilo = real.createKilo(...args);
      const original = kilo.setManualPrice.bind(kilo);
      kilo.setManualPrice = (...a: Parameters<SetManualPrice>) => {
        hook.calls.push(a);
        if (hook.refuse)
          return Promise.reject(
            new real.KiloError('below_floor', 'below floor', undefined, {
              minimumMicros: hook.refuse.minimumMicros,
            }),
          );
        return original(...a);
      };
      return kilo;
    },
  };
});

/** Tomatoes: a rule but no delivery yet, so the engine knows no cost for the product. */
async function render0() {
  const store = makeStore();
  const kilo = managerKilo(store);
  const tomatoes = await kilo.createProduct({
    name: 'Tomates grappe',
    category: 'Vrac',
    kind: 'bulk',
    saleUnit: 'kg',
    vatBps: 550,
    allergens: [],
    lossBps: 800,
  });
  await kilo.savePriceRule({
    level: 'product',
    targetId: tomatoes.id,
    targetMarginBps: 3000,
    floorMarginBps: 2000,
  });
  window.location.hash = '#/prices';
  render(<App store={store} clock={CLOCK} initialUser={MANAGER} />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: t('pricing.tab.calc') }));
  await user.type(await screen.findByLabelText(t('pricing.calc.parcel')), '14,40');
  await user.type(screen.getByLabelText(/Quantité nette/), '6');
  await user.click(await screen.findByRole('button', { name: /Valider ce prix/ }));
  return store;
}

beforeEach(() => {
  localStorage.clear();
  hook.calls.length = 0;
  hook.refuse = null;
});

describe('Prix: calculator and the engine floor', () => {
  it('sends the computed unit cost with the price (product never received)', async () => {
    await render0();
    await screen.findByText(/Prix de « Tomates grappe » validé : 3,95/);
    expect(hook.calls).toHaveLength(1);
    const [, price, opts] = hook.calls[0]!;
    expect(price).toBe(3_950_000);
    // 14,40 EUR for 6 kg, 8 % loss: 2,6087 EUR/kg, as the breakdown shows.
    expect(opts?.costMicros).toBeGreaterThan(2_600_000);
    expect(opts?.costMicros).toBeLessThan(2_620_000);
  });

  it('shows the engine minimum when it refuses', async () => {
    hook.refuse = { minimumMicros: 5_700_000 };
    await render0();
    const flat = (x: string) => x.replace(/\s/g, ' ');
    const expected = flat(t('pricing.floor', { min: eur(5_700_000), unit: t('pos.unit.kg') }));
    expect(await screen.findByText((text) => flat(text) === expected)).toBeInTheDocument();
  });

  it('shows the engine minimum in the manual tab when it refuses', async () => {
    hook.refuse = { minimumMicros: 5_700_000 };
    const store = makeStore();
    const kilo = managerKilo(store);
    await kilo.createProduct({
      name: 'Tomates grappe',
      category: 'Vrac',
      kind: 'bulk',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
    });
    window.location.hash = '#/prices';
    render(<App store={store} clock={CLOCK} initialUser={MANAGER} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.manual') }));
    await user.click(
      await screen.findByRole('button', { name: /Modifier le prix de « Tomates grappe »/ }),
    );
    await user.clear(await screen.findByLabelText(/Prix TTC/));
    await user.type(await screen.findByLabelText(/Prix TTC/), '1');
    await user.click(
      screen.getByRole('button', { name: t('pos.prices.save', { amount: eur(1_000_000) }) }),
    );
    const flat = (x: string) => x.replace(/\s/g, ' ');
    const expected = flat(t('pricing.floor', { min: eur(5_700_000), unit: t('pos.unit.kg') }));
    expect(await screen.findByText((text) => flat(text) === expected)).toBeInTheDocument();
  });
});
