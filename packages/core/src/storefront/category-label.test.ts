import { describe, expect, it } from 'vitest';
import { categoryLabel } from './category-label.js';
import { basketImageInput, productImageInput } from './image-prompt.js';
import { reduceStorefrontSource, emptyStorefrontSource } from './source.js';
import type { KiloEvent } from '../events/types.js';

/** Every category of the two pilot datasets. */
const PILOT = [
  'agrumes biscuits boissons cereales cereales_pk champignons conserves droguerie epicerie_pk',
  'epicerie_sucree epices farines frais frais_pk fruits fruits_exotiques fruits_secs',
  'huiles_vinaigres legumes legumineuses legumineuses_pk pates pates_pk salades_herbes',
  'snacking_sale the_cafe',
]
  .join(' ')
  .split(' ');

describe('categoryLabel', () => {
  it('gives a French label to every pilot slug', () => {
    for (const slug of PILOT) {
      const label = categoryLabel(slug);
      expect(label).not.toContain('_');
      expect(label).toMatch(/^\p{Lu}/u);
    }
    expect(categoryLabel('legumineuses_pk')).toBe('Légumineuses');
    expect(categoryLabel('epicerie_sucree')).toBe('Épicerie sucrée');
  });

  it('keeps a typed name and cleans an unknown slug', () => {
    for (const name of ['Légumineuses', 'Fruits secs', 'constructor', 'toString', ''])
      expect(categoryLabel(name)).toBe(name);
    expect(categoryLabel('plats_cuisines_pk')).toBe('plats cuisines');
  });

  it('is what the product and basket prompt inputs send', () => {
    const source = emptyStorefrontSource();
    const events = [
      {
        type: 'product.created',
        payload: {
          product: {
            id: 'p1',
            name: 'Pois chiches',
            category: 'legumineuses_pk',
            saleUnit: 'piece',
            kind: 'packaged',
          },
        },
      },
      {
        type: 'storefront.offer_set',
        payload: {
          offer: {
            id: 'o1',
            kind: 'basket',
            title: 'Panier',
            description: '',
            validFrom: '2026-01-01T00:00:00.000Z',
            validTo: '2027-01-01T00:00:00.000Z',
            items: [{ productId: 'p1', quantity: 1000 }],
            priceTtcMicros: 2_000_000,
          },
        },
      },
    ];
    events.forEach((e, i) =>
      reduceStorefrontSource(source, {
        ...e,
        id: `e${i}`,
        deviceId: 'd',
        seq: i + 1,
        at: '2026-01-01T00:00:00.000Z',
      } as unknown as KiloEvent),
    );
    expect(productImageInput(source, 'p1')?.category).toBe('Légumineuses');
    expect(basketImageInput(source, 'o1')?.lines[0]?.category).toBe('Légumineuses');
  });
});
