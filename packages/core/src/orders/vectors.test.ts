// Golden vectors of orders: own cases, plus analytics/fixtures/golden/orders.json when present.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { priceOrder } from './pricing.js';
import { availableSlots } from './slots.js';
import type { OrderingStorefront, PickupSlot } from './types.js';
import { validateOrderRequest } from './validate.js';
import own from './vectors.json';

interface VectorCase {
  name: string;
  /** The settings are `storefront.ordering`. */
  storefront: OrderingStorefront;
  request: unknown;
  now: string;
  expected: {
    ok: boolean;
    estimatedTotal: number | null;
    errors: string[];
    slots: PickupSlot[];
  };
}

const instants = (slots: PickupSlot[]) =>
  slots.map((s) => [Date.parse(s.start), Date.parse(s.end)]);

function run(c: VectorCase): void {
  const settings = c.storefront.ordering;
  const checked = validateOrderRequest(c.request, c.storefront, c.now, settings);
  expect(checked.ok).toBe(c.expected.ok);
  expect(checked.ok ? [] : checked.errors.map((e) => e.code)).toEqual(c.expected.errors);
  if (checked.ok) {
    const priced = priceOrder(checked.value.lines, c.storefront);
    expect(priced.ok && priced.value.estimatedTotalMicros).toBe(c.expected.estimatedTotal);
  } else expect(c.expected.estimatedTotal).toBeNull();
  expect(instants(availableSlots(settings, settings.openingHours, c.now))).toEqual(
    instants(c.expected.slots),
  );
}

describe('order vectors (core)', () => {
  it.each((own.cases as unknown as VectorCase[]).map((c) => [c.name, c] as const))('%s', (_n, c) =>
    run(c),
  );
});

const golden = fileURLToPath(
  new URL('../../../../analytics/fixtures/golden/orders.json', import.meta.url),
);

describe.skipIf(!existsSync(golden))('order golden vectors (analytics)', () => {
  it('reproduces every case exactly', () => {
    const { cases } = JSON.parse(readFileSync(golden, 'utf8')) as { cases: VectorCase[] };
    expect(cases.length).toBeGreaterThan(0);
    for (const c of cases) run(c);
  });
});
