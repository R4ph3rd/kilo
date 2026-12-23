import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createKilo, MemoryEventStore } from '@kilo/db';
import { beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { App } from '../../App';
import { MANAGER } from '../../test/helpers';
import { CASHIER, makeRig, managerKilo, renderPos, type Rig } from '../../test/pos';
import { freezeGrid, shownGrid, type GridTile } from './model';

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig();
  await rig.kilo.recomputeGrid('delivery');
});

/** A manager Kilo on the rig's store whose clock moves forward: a later recompute always wins. */
function later(r: Rig) {
  let n = 0;
  return createKilo({
    store: r.store,
    clock: () => new Date(Date.UTC(2026, 0, 5, 9, 1 + n++)).toISOString(),
    actor: 'seed',
    role: 'manager',
  });
}

const dyn = (id: string) => screen.findByTestId(`dyn-${id}`);
const dynIds = (zone: HTMLElement) =>
  within(zone)
    .queryAllByTestId(/^dyn-/)
    .map((e) => e.dataset.testid);

describe('Zone dynamique', () => {
  it('shows the recorded grid tiles with their price and no reason pin, before the pinned zone', async () => {
    const grid = (await rig.kilo.queries.currentGrid())!;
    expect(grid.tiles.length).toBeGreaterThan(0);
    renderPos(rig, 'sale');
    const zone = await screen.findByTestId('dynamic-slot');
    await waitFor(() => expect(dynIds(zone)).toHaveLength(grid.tiles.length));
    expect(dynIds(zone)).toEqual(grid.tiles.map((g) => `dyn-${g.productId}`));
    const pinned = screen.getByTestId('pinned-zone');
    expect(zone.compareDocumentPosition(pinned) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const first = await dyn(grid.tiles[0]!.productId);
    expect(first.textContent).not.toMatch(/Top vente|Nouvel arrivage|À écouler/);
    expect(zone.querySelector('.kl-tile__tags')?.textContent ?? '').not.toMatch(/[A-Za-zÀ-ÿ]/);
    expect(first.textContent).toMatch(/\d,\d\d/);
  });

  it('adds a line from a dynamic tile', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await dyn(rig.seed.lentilles));
    expect(
      within(screen.getByTestId('ticket-panel')).getByText('Lentilles vertes 500 g'),
    ).toBeInTheDocument();
  });

  it('removes a product that runs out from the dynamic zone at once when no ticket is open', async () => {
    renderPos(rig, 'sale');
    const zone = await screen.findByTestId('dynamic-slot');
    await dyn(rig.seed.lentilles);
    const before = dynIds(zone);
    await act(async () => {
      await rig.kilo.recordInventory({ productId: rig.seed.lentilles, countedQty: 0 });
    });
    await waitFor(() => expect(dynIds(zone)).not.toContain(`dyn-${rig.seed.lentilles}`));
    expect(dynIds(zone)).toEqual(before.filter((id) => id !== `dyn-${rig.seed.lentilles}`));
  });

  it('drops a product emptied by events synced from another register, only when no ticket is open', async () => {
    const user = userEvent.setup();
    const other = new MemoryEventStore({ storeId: 's', deviceId: 'd2' });
    await other.importRemote(await rig.store.all());
    const otherKilo = managerKilo(other);
    const remoteEmpty = async (productId: string) => {
      await otherKilo.recordInventory({ productId, countedQty: 0 });
      const known = new Set((await rig.store.all()).map((e) => e.id));
      const fresh = (await other.all()).filter((e) => !known.has(e.id));
      await act(async () => {
        await rig.store.importRemote(fresh);
      });
    };
    renderPos(rig, 'sale');
    const zone = await screen.findByTestId('dynamic-slot');
    await dyn(rig.seed.lentilles);
    const before = dynIds(zone);
    // Ticket open: the frozen grid keeps the tile, greyed.
    await user.click(await dyn(rig.seed.lentilles));
    await remoteEmpty(rig.seed.lentilles);
    const tileEl = await dyn(rig.seed.lentilles);
    await waitFor(() => expect(tileEl.dataset.stock).toBe('out'));
    expect(dynIds(zone)).toEqual(before);
    await user.click(
      within(screen.getByTestId('ticket-panel')).getByRole('button', { name: /En attente/ }),
    );
    await waitFor(() => expect(dynIds(zone)).not.toContain(`dyn-${rig.seed.lentilles}`));
    expect(dynIds(zone)).toEqual(before.filter((id) => id !== `dyn-${rig.seed.lentilles}`));
  });

  it('drops a product emptied by a remote register at once when no ticket is open', async () => {
    const other = new MemoryEventStore({ storeId: 's', deviceId: 'd2' });
    await other.importRemote(await rig.store.all());
    const otherKilo = managerKilo(other);
    renderPos(rig, 'sale');
    const zone = await screen.findByTestId('dynamic-slot');
    await dyn(rig.seed.lentilles);
    const before = dynIds(zone);
    await otherKilo.recordInventory({ productId: rig.seed.lentilles, countedQty: 0 });
    const known = new Set((await rig.store.all()).map((e) => e.id));
    const fresh = (await other.all()).filter((e) => !known.has(e.id));
    await act(async () => {
      await rig.store.importRemote(fresh);
    });
    await waitFor(() => expect(dynIds(zone)).not.toContain(`dyn-${rig.seed.lentilles}`));
    expect(dynIds(zone)).toEqual(before.filter((id) => id !== `dyn-${rig.seed.lentilles}`));
  });

  it('keeps a product that ran out in place, marked Rupture, while a ticket is open, then drops it', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    const zone = await screen.findByTestId('dynamic-slot');
    await user.click(await dyn(rig.seed.lentilles));
    const before = dynIds(zone);
    expect(before).toContain(`dyn-${rig.seed.lentilles}`);
    await act(async () => {
      await rig.kilo.recordInventory({ productId: rig.seed.lentilles, countedQty: 0 });
    });
    const tileEl = await dyn(rig.seed.lentilles);
    await waitFor(() => expect(tileEl.dataset.stock).toBe('out'));
    expect(within(tileEl).getByText('Rupture')).toBeInTheDocument();
    expect(dynIds(zone)).toEqual(before);
    await user.click(tileEl);
    const dlg = within(await screen.findByRole('dialog'));
    expect(dlg.getByText(t('pos.oos.title'))).toBeInTheDocument();
    await user.click(dlg.getByRole('button', { name: t('pos.oos.confirm') }));
    await user.click(
      within(screen.getByTestId('ticket-panel')).getByRole('button', { name: /En attente/ }),
    );
    await waitFor(() => expect(dynIds(zone)).not.toContain(`dyn-${rig.seed.lentilles}`));
  });

  it('asks the same confirmation from the catalogue for an out-of-stock product', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await act(async () => {
      await rig.kilo.recordInventory({ productId: rig.seed.lentilles, countedQty: 0 });
    });
    const el = await screen.findByTestId(`tile-${rig.seed.lentilles}`);
    await waitFor(() => expect(el.dataset.stock).toBe('out'));
    await user.click(el);
    expect(await screen.findByText(t('pos.oos.title'))).toBeInTheDocument();
  });

  it('shows a low-stock badge from the stock flags', async () => {
    await rig.kilo.saveLowStockThreshold(rig.seed.lentilles, 1_000_000);
    renderPos(rig, 'sale');
    const el = await dyn(rig.seed.lentilles);
    expect(el.dataset.stock).toBe('low');
    expect(within(el).getByText('Stock bas')).toBeInTheDocument();
  });

  it('applies a recompute only after the open ticket is completed, held or cancelled', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    const zone = await screen.findByTestId('dynamic-slot');
    await dyn(rig.seed.lentilles);
    const before = dynIds(zone);
    await user.click(await dyn(rig.seed.lentilles));
    // A new top product and a recompute while the ticket is open.
    let newId = '';
    const k2 = later(rig);
    await act(async () => {
      const p = await rig.kilo.createProduct({
        name: 'Aaa nouveau',
        category: 'Épicerie',
        kind: 'packaged',
        saleUnit: 'piece',
        vatBps: 550,
        allergens: [],
      });
      newId = p.id;
      await rig.kilo.setManualPrice(newId, 1_000_000);
      await k2.recomputeGrid('delivery');
    });
    await screen.findByTestId(`tile-${newId}`);
    expect(dynIds(zone)).toEqual(before);
    await user.click(
      within(screen.getByTestId('ticket-panel')).getByRole('button', { name: /En attente/ }),
    );
    const after = (await rig.kilo.queries.currentGrid())!.tiles.map((g) => `dyn-${g.productId}`);
    await waitFor(() => expect(dynIds(zone)).toEqual(after));
  });

  it('recomputes the grid at register opening when none was computed today', async () => {
    const before = (await rig.store.byType('grid.computed')).length;
    window.location.hash = '#/sale';
    render(
      <App
        store={rig.store}
        clock={() => '2026-01-06T07:00:00.000Z'}
        initialUser={MANAGER}
        device={rig.store.deviceId}
        devices={{ scale: rig.scale, drawer: rig.drawer, printer: rig.printer }}
        drafts={rig.drafts}
        lookup={{ lookup: async () => ({ status: 'unavailable', reason: 'offline' }) }}
      />,
    );
    await screen.findByTestId('dynamic-slot');
    await waitFor(async () => {
      const all = await rig.store.byType('grid.computed');
      expect(all).toHaveLength(before + 1);
      expect((all[all.length - 1]!.payload as { trigger: string }).trigger).toBe('opening');
    });
  });
});

describe('Retours, contrôle de stock', () => {
  it('marks a line sold without a price snapshot', async () => {
    const p = await rig.kilo.createProduct({
      name: 'Sans prix',
      category: 'Vrac',
      kind: 'bulk',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
    });
    await rig.kilo.completeSale({
      lines: [{ kind: 'label_price', productId: p.id, amountMicros: 1_200_000 }],
      payments: [{ method: 'cash', amountMicros: 1_200_000 }],
    });
    const user = userEvent.setup();
    renderPos(rig, 'returns', CASHIER);
    await user.type(await screen.findByLabelText(t('pos.returns.number')), '1');
    await user.click(await screen.findByRole('row', { name: /1/ }));
    expect(await screen.findByText(t('pos.line.stockCheck'))).toBeInTheDocument();
  });
});

// ---- Property test: invariants 7 and 8 ----

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('Property: grid view and recompute', () => {
  it('never changes the rendered tiles while a ticket is open; never places an out-of-stock product', async () => {
    for (let seed = 1; seed <= 8; seed++) {
      const r = rng(seed);
      const g = await makeRig();
      const k = later(g);
      const ids = [g.seed.lentilles, g.seed.tomates];
      let open = false;
      let frozen: GridTile[] | null = null;
      let seen: string[] | null = null;
      for (let step = 0; step < 14; step++) {
        const op = Math.floor(r() * 6);
        if (op === 0) open = true;
        else if (op === 1)
          open = false; // complete, hold or cancel
        else if (op === 2) await k.recomputeGrid('delivery');
        else if (op === 3) await k.recomputeGrid('nightly');
        else if (op === 4)
          await k.recordInventory({ productId: ids[Math.floor(r() * 2)]!, countedQty: 0 });
        else await k.recomputeGrid('opening');
        const live = (await k.queries.currentGrid())?.tiles ?? [];
        if (op === 2 || op === 3 || op === 5) {
          // Invariant 8: what a recompute places is in stock at that moment.
          const flags = await k.queries.stockFlags();
          for (const tile of live) expect(flags[tile.productId]).not.toBe('out');
        }
        frozen = freezeGrid(frozen, open, live);
        const shown = shownGrid(open ? frozen : null, live).map((x) => x.productId);
        if (!open) seen = null;
        else if (seen === null) seen = shown;
        else expect(shown).toEqual(seen); // invariant 7
      }
    }
  });
});

describe('Zone dynamique, split depletion (R3-F1, R3-F2)', () => {
  /** Two registers each remove half of the stock: neither writes a grid.computed. */
  async function splitDeplete(productId: string) {
    const other = new MemoryEventStore({ storeId: 's', deviceId: 'd2' });
    await other.importRemote(await rig.store.all());
    const otherKilo = managerKilo(other);
    const total = (await rig.kilo.queries.stockByProduct()).find(
      (p) => p.productId === productId,
    )!.quantity;
    const half = Math.floor(total / 2);
    await otherKilo.recordInventory({ productId, countedQty: total - half });
    await act(async () => {
      await rig.kilo.recordInventory({ productId, countedQty: half });
    });
    const known = new Set((await rig.store.all()).map((e) => e.id));
    const fresh = (await other.all()).filter((e) => !known.has(e.id));
    expect(fresh.map((e) => e.type)).not.toContain('grid.computed');
    await act(async () => {
      await rig.store.importRemote(fresh);
    });
    const grid = (await rig.kilo.queries.currentGrid())!;
    expect(grid.tiles.some((g) => g.productId === productId)).toBe(true);
  }

  it('(a) drops the tile with no ticket open', async () => {
    renderPos(rig, 'sale');
    const zone = await screen.findByTestId('dynamic-slot');
    await dyn(rig.seed.tomates);
    const before = dynIds(zone);
    await splitDeplete(rig.seed.tomates);
    await waitFor(() => expect(dynIds(zone)).not.toContain(`dyn-${rig.seed.tomates}`));
    expect(dynIds(zone)).toEqual(before.filter((id) => id !== `dyn-${rig.seed.tomates}`));
  });

  it('(b) keeps the tile absent and the order unchanged when a ticket opens', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    const zone = await screen.findByTestId('dynamic-slot');
    await dyn(rig.seed.tomates);
    await splitDeplete(rig.seed.tomates);
    await waitFor(() => expect(dynIds(zone)).not.toContain(`dyn-${rig.seed.tomates}`));
    const hidden = dynIds(zone);
    await user.click(screen.getByTestId(`dyn-${rig.seed.lentilles}`));
    await within(screen.getByTestId('ticket-panel')).findByText('Lentilles vertes 500 g');
    expect(screen.queryByTestId(`dyn-${rig.seed.tomates}`)).toBeNull();
    expect(dynIds(zone)).toEqual(hidden);
  });

  it('(c) keeps the tile in place, greyed, while a ticket is open, until it is held', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    const zone = await screen.findByTestId('dynamic-slot');
    await dyn(rig.seed.tomates);
    const before = dynIds(zone);
    await user.click(await dyn(rig.seed.lentilles));
    await splitDeplete(rig.seed.tomates);
    const el = await dyn(rig.seed.tomates);
    await waitFor(() => expect(el.dataset.stock).toBe('out'));
    expect(dynIds(zone)).toEqual(before);
    await user.click(
      within(screen.getByTestId('ticket-panel')).getByRole('button', { name: /En attente/ }),
    );
    await waitFor(() => expect(dynIds(zone)).not.toContain(`dyn-${rig.seed.tomates}`));
  });
});

describe('Onglets de la zone de vente', () => {
  it('defaults to Zone dynamique and keeps the tab after adding a line', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await screen.findByTestId('dynamic-slot');
    expect(screen.getByRole('tab', { name: t('pos.zone.dynamic') })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(await dyn(rig.seed.lentilles));
    expect(screen.getByRole('tab', { name: t('pos.zone.dynamic') })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('switches tabs, shows one zone at a time, and the dynamic order is unchanged while a ticket is open', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    const zone = await screen.findByTestId('dynamic-slot');
    await waitFor(() => expect(dynIds(zone).length).toBeGreaterThan(0));
    const before = dynIds(zone);
    await user.click(await dyn(rig.seed.lentilles));
    await user.click(screen.getByRole('tab', { name: t('pos.zone.catalogue') }));
    expect(screen.getByTestId('catalogue-grid')).toBeVisible();
    expect(zone).not.toBeVisible();
    await user.click(screen.getByRole('tab', { name: t('pos.zone.pinned') }));
    expect(screen.getByTestId('pinned-zone')).toBeVisible();
    await user.click(screen.getByRole('tab', { name: t('pos.zone.dynamic') }));
    expect(zone).toBeVisible();
    expect(dynIds(zone)).toEqual(before);
  });
});
