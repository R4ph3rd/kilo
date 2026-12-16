import { describe, expect, it } from 'vitest';
import { validateEventPayload } from '@kilo/core';
import { KiloError } from './errors.js';
import { STORE_DEFAULT_RULE } from './pricing.js';
import { KiloState } from './state.js';
import { makePos } from './test-util.js';

const DAY = '2026-03-10T09:00:00.000Z'; // Tuesday, ISO week 11

async function setup(role: 'manager' | 'cashier' | 'receiver' = 'manager') {
  const p = makePos({ role, start: DAY });
  const { kilo } = p;
  await p.store.append({
    type: 'settings.changed',
    actor: 'seed',
    payload: { key: 'store.name', value: 'Boutique test' },
  });
  const supplier = await kilo.createSupplier({ name: 'Terres du Sud' });
  const lentils = await kilo.createProduct({
    name: 'Lentilles vertes vrac',
    category: 'Vrac',
    kind: 'bulk',
    saleUnit: 'kg',
    vatBps: 550,
    allergens: [],
    lossBps: 200,
  });
  const tomatoes = await kilo.createProduct({
    name: 'Tomates grappe',
    category: 'Fruits et légumes',
    kind: 'produce',
    saleUnit: 'kg',
    vatBps: 550,
    allergens: [],
    lossBps: 800,
  });
  const spL = await kilo.createSupplierProduct({
    supplierId: supplier.id,
    productId: lentils.id,
    packSizeGrams: 10_000,
    purchasePriceHtMicros: 38_000_000,
  });
  const spT = await kilo.createSupplierProduct({
    supplierId: supplier.id,
    productId: tomatoes.id,
    packSizeGrams: 6_000,
    purchasePriceHtMicros: 14_400_000,
  });
  return { ...p, supplier, lentils, tomatoes, spL, spT };
}
type Ctx = Awaited<ReturnType<typeof setup>>;

let counter = 0;
async function deliver(c: Ctx, lines: { sp: string; price: number }[]) {
  const d = await c.kilo.openDelivery({
    supplierId: c.supplier.id,
    number: `BL-${++counter}`,
    date: c.ctl.now.slice(0, 10),
  });
  for (const l of lines)
    await c.kilo.addLine(d.id, {
      supplierProductId: l.sp,
      packCount: 1,
      priceMicros: l.price,
      expiry: '2026-12-31',
      lotNumber: `L${counter}`,
    });
  const r = await c.kilo.validateDelivery(d.id);
  expect(r.ok).toBe(true);
  return r;
}

async function rules(c: Ctx) {
  await c.kilo.savePriceRule({
    level: 'product',
    targetId: c.lentils.id,
    targetMarginBps: 3500,
    floorMarginBps: 2500,
  });
  await c.kilo.savePriceRule({
    level: 'product',
    targetId: c.tomatoes.id,
    targetMarginBps: 3000,
    floorMarginBps: 2000,
  });
}

const pending = (c: Ctx) => c.kilo.queries.pendingProposals();
const kg = (c: Ctx, productId: string, grams: number) =>
  c.kilo.completeSale({
    lines: [{ kind: 'weight', productId, grossGrams: grams }],
    payments: [{ method: 'cash', amountMicros: 100_000_000 }],
  });

describe('margin rules', () => {
  it('defaults to 30 % / 20 % / 0.05 EUR and resolves product, category, store', async () => {
    const c = await setup();
    const q = c.kilo.queries;
    expect(STORE_DEFAULT_RULE).toEqual({
      targetMarginBps: 3000,
      floorMarginBps: 2000,
      stepMicros: 50_000,
    });
    expect(await q.effectiveRule(c.lentils.id)).toMatchObject({
      targetMarginBps: 3000,
      floorMarginBps: 2000,
      stepMicros: 50_000,
      source: { target: 'store', floor: 'store', step: 'store' },
    });
    await c.kilo.savePriceRule({
      level: 'store',
      targetMarginBps: 3200,
      floorMarginBps: 2200,
      stepMicros: 100_000,
    });
    await c.kilo.savePriceRule({
      level: 'category',
      targetId: 'Vrac',
      targetMarginBps: 3600,
      floorMarginBps: 2600,
    });
    expect(await q.effectiveRule(c.lentils.id)).toMatchObject({
      targetMarginBps: 3600,
      floorMarginBps: 2600,
      stepMicros: 100_000,
      source: { target: 'category', step: 'store' },
    });
    await c.kilo.savePriceRule({
      level: 'product',
      targetId: c.lentils.id,
      targetMarginBps: 4000,
      floorMarginBps: 3000,
      stepMicros: 50_000,
    });
    expect(await q.effectiveRule(c.lentils.id)).toMatchObject({
      targetMarginBps: 4000,
      stepMicros: 50_000,
      source: { target: 'product', step: 'product' },
    });
    expect(await q.effectiveRule(c.tomatoes.id)).toMatchObject({ targetMarginBps: 3200 });
    expect(await q.effectiveRule('nope')).toBeNull();
  });

  it('is manager only and validates its input', async () => {
    const c = await setup();
    const rule = { level: 'store', targetMarginBps: 3000, floorMarginBps: 2000 } as const;
    const cashier = await setup('cashier');
    await expect(cashier.kilo.savePriceRule(rule)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(cashier.kilo.saveApproachRate('x', 100)).rejects.toMatchObject({
      code: 'forbidden',
    });
    const bad = (r: object) =>
      expect(c.kilo.savePriceRule({ ...rule, ...r } as never)).rejects.toMatchObject({
        code: 'invalid_input',
      });
    await bad({ targetMarginBps: 10_000 });
    await bad({ targetMarginBps: 29.5 });
    await bad({ floorMarginBps: 3100 });
    await bad({ stepMicros: 75_000 });
    await bad({ targetId: 'x' });
    await bad({ level: 'product' });
    await bad({ level: 'galaxy' });
    await expect(
      c.kilo.savePriceRule({ ...rule, level: 'product', targetId: 'nope' }),
    ).rejects.toMatchObject({ code: 'not_found' });
    await expect(
      c.kilo.savePriceRule({ ...rule, level: 'category', targetId: 'Nope' }),
    ).rejects.toMatchObject({ code: 'not_found' });
    expect(validateEventPayload('price_rule.set', { ...rule, targetId: null })).toBeUndefined();
    expect(
      validateEventPayload('price_rule.set', { ...rule, level: 'product', targetId: null }),
    ).toMatch(/targetId/);
    expect(validateEventPayload('price_rule.set', { ...rule, floorMarginBps: 4000 })).toMatch(
      /floor/,
    );
  });

  it('stores the approach rate per supplier in settings, default 0', async () => {
    const c = await setup();
    expect(await c.kilo.queries.approachRate(c.supplier.id)).toBe(0);
    await c.kilo.saveApproachRate(c.supplier.id, 500);
    expect(await c.kilo.queries.approachRate(c.supplier.id)).toBe(500);
    expect((await c.kilo.state()).settings.get(`approach:${c.supplier.id}`)).toBe(500);
    await expect(c.kilo.saveApproachRate('nope', 1)).rejects.toMatchObject({ code: 'not_found' });
    await expect(c.kilo.saveApproachRate(c.supplier.id, -1)).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });
});

describe('proposals at delivery and the review queue', () => {
  it('lentils and tomatoes: delivery proposes 6.30 and 3.95, accept freezes the snapshot', async () => {
    const c = await setup();
    await rules(c);
    const r = await deliver(c, [
      { sp: c.spL.id, price: 38_000_000 },
      { sp: c.spT.id, price: 14_400_000 },
    ]);
    if (!r.ok) return;
    expect(r.events.filter((e) => e.type === 'price.validated')).toHaveLength(0);
    expect(await c.kilo.queries.priceOf(c.lentils.id)).toBeNull();
    const queue = await pending(c);
    expect(queue).toHaveLength(2);
    const l = queue.find((p) => p.productId === c.lentils.id)!;
    const t = queue.find((p) => p.productId === c.tomatoes.id)!;
    expect(l).toMatchObject({
      status: 'pending',
      origin: 'delivery',
      costMicros: 3_877_551,
      proposedPriceTtcMicros: 6_300_000,
      previousPriceTtcMicros: null,
      targetMarginBps: 3500,
      floorMarginBps: 2500,
    });
    expect(l.deliveryId).toBeTruthy();
    expect(l.realMarginPpm! / 10_000).toBeCloseTo(35.1, 1);
    expect(t).toMatchObject({ costMicros: 2_608_696, proposedPriceTtcMicros: 3_950_000 });
    expect(t.realMarginPpm! / 10_000).toBeCloseTo(30.3, 1);
    // floor: 3.877551 / 0.75 * 1.055 = 5.4543 rounded up to 5.50
    expect(l.floorMinimumMicros).toBe(5_500_000);

    const snap = await c.kilo.acceptProposal(l.proposalId);
    expect(snap).toMatchObject({
      productId: c.lentils.id,
      priceTtcMicros: 6_300_000,
      unitPriceMicros: 6_300_000,
      costMicros: 3_877_551,
      origin: 'delivery',
    });
    expect((await c.kilo.queries.priceOf(c.lentils.id))!.id).toBe(snap.id);
    expect((await pending(c)).map((p) => p.productId)).toEqual([c.tomatoes.id]);
    const t2 = await c.kilo.acceptProposal(t.proposalId);
    expect(t2.priceTtcMicros).toBe(3_950_000);
    expect(await pending(c)).toEqual([]);
  });

  it('uses the approach rate and the product loss in the proposal cost', async () => {
    const c = await setup();
    await c.kilo.saveApproachRate(c.supplier.id, 1000);
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    const [p] = await pending(c);
    // 38 * 1.10 / (10 * 0.98) = 4.2653061
    expect(p!.costMicros).toBe(4_265_306);
    const noLoss = await c.kilo.createProduct({
      name: 'Pois',
      category: 'Vrac',
      kind: 'bulk',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
    });
    const sp = await c.kilo.createSupplierProduct({
      supplierId: c.supplier.id,
      productId: noLoss.id,
      packSizeGrams: 10_000,
      purchasePriceHtMicros: 20_000_000,
    });
    await c.kilo.saveApproachRate(c.supplier.id, 0);
    await deliver(c, [{ sp: sp.id, price: 20_000_000 }]);
    const pois = (await pending(c)).find((x) => x.productId === noLoss.id)!;
    expect(pois.costMicros).toBe(2_000_000);
    await c.kilo.saveProductLoss(noLoss.id, 1000);
    await deliver(c, [{ sp: sp.id, price: 20_000_000 }]);
    const again = (await pending(c)).find((x) => x.productId === noLoss.id)!;
    expect(again.costMicros).toBe(2_222_222);
    expect(again.proposalId).not.toBe(pois.proposalId);
  });

  it('proposes only above 3 % once a cost is known; latest proposal supersedes', async () => {
    const c = await setup();
    await rules(c);
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    await c.kilo.acceptProposal((await pending(c))[0]!.proposalId);
    await deliver(c, [{ sp: c.spL.id, price: 38_760_000 }]); // +2 %
    expect(await pending(c)).toEqual([]);
    await deliver(c, [{ sp: c.spL.id, price: 39_900_000 }]); // +5 %
    const [p2] = await pending(c);
    expect(p2).toMatchObject({ previousPriceTtcMicros: 6_300_000, previousCostMicros: 3_877_551 });
    await deliver(c, [{ sp: c.spL.id, price: 30_000_000 }]); // -21 %
    const queue = await pending(c);
    expect(queue).toHaveLength(1);
    expect(queue[0]!.proposalId).not.toBe(p2!.proposalId);
    expect((await c.kilo.queries.proposal(p2!.proposalId))!.status).toBe('superseded');
    await expect(c.kilo.acceptProposal(p2!.proposalId)).rejects.toMatchObject({
      code: 'proposal_closed',
    });
  });

  it('exactly +3 % on a product with a loss rate does not propose; just above does', async () => {
    const c = await setup();
    await rules(c);
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    await c.kilo.acceptProposal((await pending(c))[0]!.proposalId);
    await deliver(c, [{ sp: c.spL.id, price: 39_140_000 }]); // exactly +3 %: costs 3 877 551 -> 3 993 878
    expect(await pending(c)).toEqual([]);
    await deliver(c, [{ sp: c.spL.id, price: 39_160_000 }]); // just above 3 %
    expect(await pending(c)).toHaveLength(1);
  });

  it('never writes price.validated on its own', async () => {
    const c = await setup();
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    await deliver(c, [{ sp: c.spL.id, price: 50_000_000 }]);
    const types = (await c.store.all()).map((e) => e.type);
    expect(types.filter((t) => t === 'price.proposed')).toHaveLength(2);
    expect(types).not.toContain('price.validated');
  });

  it('is manager only; unknown proposals are not_found', async () => {
    const c = await setup();
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    const id = (await pending(c))[0]!.proposalId;
    await expect(c.kilo.acceptProposal('nope')).rejects.toMatchObject({ code: 'not_found' });
    const recv = makePos({ role: 'receiver', start: DAY, store: c.store }).kilo;
    await expect(recv.acceptProposal(id)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(recv.adjustProposal(id, 9_000_000)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(recv.ignoreProposal(id, 'x')).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('adjust refuses a price under the floor with the minimum, else validates it', async () => {
    const c = await setup();
    await rules(c);
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    const p = (await pending(c))[0]!;
    const err = await c.kilo.adjustProposal(p.proposalId, 5_450_000).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(KiloError);
    expect(err).toMatchObject({ code: 'below_floor', data: { minimumMicros: 5_500_000 } });
    expect((await pending(c))[0]!.proposalId).toBe(p.proposalId);
    expect(await c.kilo.queries.priceOf(c.lentils.id)).toBeNull();
    const snap = await c.kilo.adjustProposal(p.proposalId, 5_500_000);
    expect(snap).toMatchObject({ priceTtcMicros: 5_500_000, costMicros: 3_877_551 });
    expect(snap.origin).toBe('adjusted');
    expect(await pending(c)).toEqual([]);
    expect((await c.kilo.queries.proposal(p.proposalId))!.status).toBe('superseded');
    await expect(c.kilo.adjustProposal(p.proposalId, 7_000_000)).rejects.toMatchObject({
      code: 'proposal_closed',
    });
    await expect(c.kilo.adjustProposal('nope', 7_000_000)).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('ignore records price.rejected; only a further change above 3 % proposes again', async () => {
    const c = await setup();
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    const p = (await pending(c))[0]!;
    await c.kilo.ignoreProposal(p.proposalId, 'trop cher');
    expect(await pending(c)).toEqual([]);
    expect(await c.kilo.queries.proposal(p.proposalId)).toMatchObject({
      status: 'ignored',
      reason: 'trop cher',
    });
    expect((await c.store.all()).some((e) => e.type === 'price.rejected')).toBe(true);
    await expect(c.kilo.ignoreProposal(p.proposalId, null)).rejects.toMatchObject({
      code: 'proposal_closed',
    });
    await c.kilo.setManualPrice(c.lentils.id, 6_500_000);
    await deliver(c, [{ sp: c.spL.id, price: 38_500_000 }]); // +1.3 % from the ignored cost
    expect(await pending(c)).toEqual([]);
    await deliver(c, [{ sp: c.spL.id, price: 40_000_000 }]); // +5 %
    expect(await pending(c)).toHaveLength(1);
  });

  it('a product with no validated price is proposed at every delivery', async () => {
    const c = await setup();
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    const a = (await pending(c))[0]!;
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    const b = (await pending(c))[0]!;
    expect(b.proposalId).not.toBe(a.proposalId);
    expect(await pending(c)).toHaveLength(1);
  });

  it('two lines of one product in a delivery give one proposal when the cost is the same', async () => {
    const c = await setup();
    await deliver(c, [
      { sp: c.spL.id, price: 38_000_000 },
      { sp: c.spL.id, price: 38_000_000 },
    ]);
    const n = (await c.store.all()).filter((e) => e.type === 'price.proposed').length;
    expect(n).toBe(1);
  });
});

describe('the price in force during a pending proposal', () => {
  it('keeps selling at the old snapshot until validation (invariant 3)', async () => {
    const c = await setup();
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    await c.kilo.acceptProposal((await pending(c))[0]!.proposalId);
    const old = (await c.kilo.queries.priceOf(c.lentils.id))!;
    await deliver(c, [{ sp: c.spL.id, price: 46_000_000 }]);
    const prop = (await pending(c))[0]!;
    c.ctl.now = '2026-03-10T10:00:00.000Z';
    const sale = await kg(c, c.lentils.id, 1000);
    expect(sale.sale.lines[0]!.priceSnapshotId).toBe(old.id);
    expect(sale.sale.lines[0]!.unitPriceMicros).toBe(old.priceTtcMicros);
    expect((await c.kilo.queries.priceOf(c.lentils.id))!.id).toBe(old.id);
    c.ctl.now = '2026-03-10T11:00:00.000Z';
    const fresh = await c.kilo.acceptProposal(prop.proposalId);
    c.ctl.now = '2026-03-10T12:00:00.000Z';
    const after = await kg(c, c.lentils.id, 1000);
    expect(after.sale.lines[0]!.priceSnapshotId).toBe(fresh.id);
    expect((await c.kilo.queries.ticket(sale.sale.id))!.sale.lines[0]!.unitPriceMicros).toBe(
      old.priceTtcMicros,
    );
  });
});

describe('floor at every save', () => {
  it('setManualPrice applies the floor from the last known cost', async () => {
    const c = await setup();
    await expect(c.kilo.setManualPrice(c.lentils.id, 100_000)).resolves.toBeTruthy(); // no cost
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    // default floor 20 %: 3.877551 / 0.8 * 1.055 = 5.1133 -> 5.15
    expect(await c.kilo.queries.minimumPrice(c.lentils.id)).toBe(5_150_000);
    const err = await c.kilo.setManualPrice(c.lentils.id, 5_100_000).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'below_floor', data: { minimumMicros: 5_150_000 } });
    const ok = await c.kilo.setManualPrice(c.lentils.id, 5_150_000);
    expect(ok.costMicros).toBe(3_877_551);
    await expect(c.kilo.queries.minimumPrice('nope')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('setManualPrice with a parcel cost: snapshot cost, floor and invalid cost', async () => {
    const c = await setup();
    // never received: no known cost, a parcel cost gives the floor: 4_000_000 / 0.8 * 1.055 = 5.275 -> 5.30
    const err = await c.kilo
      .setManualPrice(c.lentils.id, 5_250_000, { costMicros: 4_000_000 })
      .catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'below_floor', data: { minimumMicros: 5_300_000 } });
    for (const bad of [0, -1, 1.5, Number.NaN, 2 ** 60])
      await expect(
        c.kilo.setManualPrice(c.lentils.id, 6_000_000, { costMicros: bad }),
      ).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(
      c.kilo.setManualPrice(c.lentils.id, 6_000_000, { costMicros: Number.MAX_SAFE_INTEGER }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
    expect((await c.store.all()).some((e) => e.type === 'price.proposed')).toBe(false);
    const ok = await c.kilo.setManualPrice(c.lentils.id, 5_300_000, { costMicros: 4_000_000 });
    expect(ok.costMicros).toBe(4_000_000);
    expect(ok.priceTtcMicros).toBe(5_300_000);
    const hist = await c.kilo.queries.priceHistory(c.lentils.id);
    expect(hist.at(-1)).toMatchObject({ costMicros: 4_000_000, origin: 'manual' });
    expect(hist.at(-1)!.realMarginPpm).not.toBeNull();
    const costs = await c.kilo.queries.costHistory(c.lentils.id);
    expect(costs.map((x) => x.costMicros)).toContain(4_000_000);
  });

  it('a stricter product rule raises the floor for accept too', async () => {
    const c = await setup();
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    const p = (await pending(c))[0]!;
    await c.kilo.savePriceRule({
      level: 'product',
      targetId: c.lentils.id,
      targetMarginBps: 5000,
      floorMarginBps: 4000,
    });
    await expect(c.kilo.acceptProposal(p.proposalId)).rejects.toMatchObject({
      code: 'below_floor',
    });
  });
});

describe('whole cents only', () => {
  it('setManualPrice and adjustProposal refuse sub-cent prices; off-step cents stay accepted', async () => {
    const c = await setup();
    await rules(c);
    await expect(c.kilo.setManualPrice(c.lentils.id, 7_777_777)).rejects.toMatchObject({
      code: 'invalid_input',
    });
    expect((await c.store.all()).some((e) => e.type === 'price.proposed')).toBe(false);
    const ok = await c.kilo.setManualPrice(c.lentils.id, 6_310_000); // 6.31, off the 0.05 step
    expect(ok.priceTtcMicros).toBe(6_310_000);
    await deliver(c, [{ sp: c.spL.id, price: 45_000_000 }]);
    const [p] = await pending(c);
    await expect(c.kilo.adjustProposal(p!.proposalId, 7_777_777)).rejects.toMatchObject({
      code: 'invalid_input',
    });
    expect((await c.kilo.adjustProposal(p!.proposalId, 7_780_000)).priceTtcMicros).toBe(7_780_000);
  });
});

describe('history', () => {
  it('lists costs and prices, and the real margin per ISO week', async () => {
    const c = await setup();
    await rules(c);
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    const snap1 = await c.kilo.acceptProposal((await pending(c))[0]!.proposalId);
    const sell = async (iso: string, grams: number) => {
      c.ctl.now = iso;
      return kg(c, c.lentils.id, grams);
    };
    await sell('2026-03-10T10:00:00.000Z', 2000);
    await sell('2026-03-15T23:30:00.000Z', 1000); // Monday 00:30 in Paris: week 12
    c.ctl.now = '2026-03-17T08:00:00.000Z';
    await deliver(c, [{ sp: c.spL.id, price: 46_000_000 }]);
    const snap2 = await c.kilo.acceptProposal((await pending(c))[0]!.proposalId);
    await sell('2026-03-18T10:00:00.000Z', 1000);

    const costs = await c.kilo.queries.costHistory(c.lentils.id);
    expect(costs.map((x) => x.costMicros)).toEqual([3_877_551, 4_693_878]);
    expect(costs.every((x) => x.status === 'validated')).toBe(true);
    const prices = await c.kilo.queries.priceHistory(c.lentils.id);
    expect(prices.map((x) => [x.snapshotId, x.priceTtcMicros])).toEqual([
      [snap1.id, 6_300_000],
      [snap2.id, snap2.priceTtcMicros],
    ]);
    expect(prices[0]!.realMarginPpm! / 10_000).toBeCloseTo(35.1, 1);

    const weeks = await c.kilo.queries.marginByWeek(c.lentils.id);
    expect(weeks.map((w) => w.week)).toEqual(['2026-W11', '2026-W12']);
    const w11 = weeks[0]!;
    expect(w11).toMatchObject({ quantity: 2000, skippedLines: 0 });
    expect(w11.costMicros).toBe(7_755_102);
    expect(w11.revenueHtMicros).toBe(11_943_128);
    expect(w11.marginMicros).toBe(w11.revenueHtMicros - w11.costMicros);
    expect(w11.marginPpm! / 10_000).toBeCloseTo(35.07, 1);
    const w12 = weeks[1]!;
    expect(w12.quantity).toBe(2000);
    expect(w12.costMicros).toBe(3_877_551 + 4_693_878);
    await expect(c.kilo.queries.marginByWeek('nope')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('nets refunds out of the week and skips lines without a cost', async () => {
    const c = await setup();
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    await c.kilo.acceptProposal((await pending(c))[0]!.proposalId);
    c.ctl.now = '2026-03-10T10:00:00.000Z';
    const sale = await kg(c, c.lentils.id, 2000);
    await c.kilo.refund(
      sale.sale.id,
      [{ saleLineId: sale.sale.lines[0]!.id, quantity: 1000 }],
      'cash',
    );
    const [w] = await c.kilo.queries.marginByWeek(c.lentils.id);
    expect(w!.quantity).toBe(1000);
    expect(w!.revenueHtMicros).toBeGreaterThan(0);
    await c.kilo.setManualPrice(c.tomatoes.id, 4_000_000);
    await kg(c, c.tomatoes.id, 1000);
    const [wt] = await c.kilo.queries.marginByWeek(c.tomatoes.id);
    expect(wt).toMatchObject({ revenueHtMicros: 0, skippedLines: 1, marginPpm: null });
  });
});

describe('weekly margin, weighed-label lines and business days (review F9)', () => {
  it('counts label_weight and label_price lines through their snapshot cost', async () => {
    const c = await setup();
    await rules(c);
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    const snap = await c.kilo.acceptProposal((await pending(c))[0]!.proposalId);
    c.ctl.now = '2026-03-10T10:00:00.000Z';
    const r = await c.kilo.completeSale({
      lines: [
        { kind: 'label_weight', productId: c.lentils.id, grams: 1000 },
        {
          kind: 'label_price',
          productId: c.lentils.id,
          amountMicros: Math.round(snap.unitPriceMicros / 10_000) * 10_000,
        },
      ],
      payments: [{ method: 'cash', amountMicros: 100_000_000 }],
    });
    expect(r.sale.lines.map((l) => l.kind)).toEqual(['label_weight', 'label_price']);
    const [w] = await c.kilo.queries.marginByWeek(c.lentils.id);
    expect(w).toMatchObject({ week: '2026-W11', skippedLines: 0 });
    expect(w!.costMicros).toBeGreaterThan(0);
    expect(w!.revenueHtMicros).toBeGreaterThan(w!.costMicros);
    expect(w!.quantity).toBe(r.sale.lines[0]!.quantity + r.sale.lines[1]!.quantity);
  });

  it('buckets a sale by its business day, as refunds are', async () => {
    const c = await setup();
    await rules(c);
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    await c.kilo.acceptProposal((await pending(c))[0]!.proposalId);
    // Sunday 15 March (week 11) is closed, then a late sale: its business day is Monday (week 12).
    c.ctl.now = '2026-03-15T08:00:00.000Z';
    await c.kilo.closeDay(0, 0, '2026-03-15');
    c.ctl.now = '2026-03-15T10:00:00.000Z';
    const sale = await kg(c, c.lentils.id, 1000);
    expect(sale.sale.businessDay).toBe('2026-03-16');
    const weeks = await c.kilo.queries.marginByWeek(c.lentils.id);
    expect(weeks.map((w) => [w.week, w.quantity])).toEqual([['2026-W12', 1000]]);
  });
});

describe('event log properties', () => {
  it('rebuild equals the live projection; replay is idempotent; rules order-tolerant', async () => {
    const c = await setup();
    await rules(c);
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    const live = await c.kilo.state();
    const events = await c.store.all();
    const j = (s: KiloState) => JSON.stringify(s.toJSON());
    expect(j(KiloState.rebuild(events))).toBe(j(live));
    expect(j(KiloState.rebuild([...events, ...events]))).toBe(j(live));
    const first = events.find((e) => e.type === 'price_rule.set')!;
    const later = {
      ...first,
      id: 'zz-later',
      at: '2026-04-01T00:00:00.000Z',
      payload: { ...(first.payload as object), targetMarginBps: 4500 },
    } as typeof first;
    const a = KiloState.rebuild([...events, later]);
    const b = KiloState.rebuild([later, ...events]);
    const key = (s: KiloState) => JSON.stringify([...s.priceRules.entries()].sort());
    expect(key(a)).toBe(key(b));
    expect(a.priceRules.get(`product|${c.lentils.id}`)!.targetMarginBps).toBe(4500);
  });

  it('only appends and keeps the chain valid', async () => {
    const c = await setup();
    await deliver(c, [{ sp: c.spL.id, price: 38_000_000 }]);
    const before = JSON.stringify(await c.store.all());
    await c.kilo.acceptProposal((await pending(c))[0]!.proposalId);
    const after = await c.store.all();
    expect(JSON.stringify(after.slice(0, JSON.parse(before).length))).toBe(before);
    expect(await c.store.verify()).toEqual({ ok: true });
  });
});
