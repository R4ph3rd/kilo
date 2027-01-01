// Online orders for the till: `order.placed` events appended as the server would sync them, plus
// the contact and password routes of the stand-in server.
import { at, kilo, MANAGER } from './app.mjs';
import { envOf, NOW } from './env.mjs';
import { json } from './mocks.mjs';

const CONTACTS = [
  {
    orderId: 'order-1',
    customerId: 'customer-1',
    displayName: 'Léa Marchand',
    phone: '06 12 34 56 78',
    erased: false,
  },
  {
    orderId: 'order-2',
    customerId: 'customer-2',
    displayName: 'Jean-Baptiste de la Fontaine-Delacroix',
    phone: '06 98 76 54 32',
    erased: false,
  },
  {
    orderId: 'order-3',
    customerId: 'customer-3',
    displayName: 'Nadia Benali',
    phone: '07 11 22 33 44',
    erased: false,
  },
  { orderId: 'order-4', customerId: null, displayName: null, phone: null, erased: true },
];

export function mockContacts(page, { status = 200, reset = 200 } = {}) {
  const { sync } = envOf(page);
  sync.on('/v1/orders/contacts', (route) =>
    status === 0 ? route.abort() : json(route, { contacts: CONTACTS }, status),
  );
  sync.on('/password-reset', (route) =>
    reset === 0 ? route.abort() : json(route, { temporaryPassword: 'mirabelle-river-42' }, reset),
  );
}

const place = async (k, specs, hook) => {
  const catalogue = await k.queries.catalogue();
  const drafts = specs.map((spec) => {
    const lines = spec.lines.map(([key, quantity]) => {
      const item = catalogue.find((c) => c.product.id === spec.ids[key]);
      return {
        productId: item.product.id,
        kind: item.product.saleUnit === 'kg' ? 'weight' : 'unit',
        quantity,
        priceSnapshot: {
          id: item.price.id,
          unitPriceTtcMicros: item.price.unitPriceMicros,
          listPriceTtcMicros: item.price.unitPriceMicros,
          vatBps: item.product.vatBps,
          label: item.product.name,
        },
      };
    });
    return {
      type: 'order.placed',
      actor: 'server',
      payload: {
        orderId: spec.orderId,
        number: spec.number,
        customerId: spec.customerId,
        slot: spec.slot,
        lines,
        estimatedTotalMicros: lines.reduce(
          (a, l) =>
            a +
            Math.round((l.priceSnapshot.unitPriceTtcMicros * l.quantity) / 1000 / 10_000) * 10_000,
          0,
        ),
      },
    };
  });
  await hook.store.appendMany(drafts);
};

const slot = (day, hour) => ({
  start: `${day}T${hour}:00:00.000Z`,
  end: `${day}T${hour}:30:00.000Z`,
});

/** `states`: also accept K-4822 and K-4824, and mark K-4823 ready. */
export async function seedOrders(page, ids, { states = true } = {}) {
  await at(page, '2026-06-15T09:25:00+02:00');
  const specs = [
    {
      orderId: 'order-1',
      customerId: 'customer-1',
      number: 'K-4821',
      slot: slot('2026-06-15', '15'),
      lines: [
        ['lentilles', 2000],
        ['pommes', 1500],
      ],
    },
    {
      orderId: 'order-2',
      customerId: 'customer-2',
      number: 'K-4822',
      slot: slot('2026-06-15', '10'),
      lines: [
        ['confiture', 1000],
        ['riz', 2000],
        ['miel', 2000],
        ['amandes', 250],
        ['pates', 3000],
      ],
    },
    {
      orderId: 'order-3',
      customerId: 'customer-3',
      number: 'K-4823',
      slot: slot('2026-06-15', '09'),
      lines: [
        ['fraises', 2000],
        ['avoine', 500],
      ],
    },
    {
      orderId: 'order-4',
      customerId: 'customer-4',
      number: 'K-4824',
      slot: slot('2026-06-16', '08'),
      lines: [['carottes', 1000]],
    },
  ].map((s) => ({ ...s, ids }));
  await kilo(page, place, specs);
  if (states)
    await kilo(page, async (k) => {
      await k.acceptOrder('order-2');
      await k.acceptOrder('order-3');
      await k.markOrderReady('order-3');
    });
  await at(page, NOW);
  return MANAGER;
}
