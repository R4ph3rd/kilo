import type { EventDraft, Grams } from '@kilo/core';
import type { EventStore } from '../event-store.js';

/** Compact rows of analytics/fixtures (kilo-synthetic-store-v1). */
export interface SyntheticFile {
  meta: {
    products: { id: string; name: string; supplier: string; unit: string; bin?: string }[];
  };
  events: (string | number | null)[][];
}

const g = (n: unknown) => n as Grams;

/** Convert synthetic rows into Kilo events appended to `store`. Lot ids are the synthetic lot codes. */
export async function loadSynthetic(store: EventStore, data: SyntheticFile): Promise<void> {
  const actor = 'synthetic';
  const drafts: EventDraft[] = [];
  const spOf = (p: string) => `sp-${p}`;
  const suppliers = new Set<string>();
  for (const p of data.meta.products) {
    if (!suppliers.has(p.supplier)) {
      suppliers.add(p.supplier);
      drafts.push({
        type: 'supplier.created',
        actor,
        payload: {
          supplier: {
            id: p.supplier,
            name: `Fournisseur ${p.supplier}`,
            siret: null,
            leadTimeDays: null,
          },
        },
      });
    }
    drafts.push({
      type: 'product.created',
      actor,
      payload: {
        product: {
          id: p.id,
          name: p.name,
          category: 'Vrac',
          kind: 'bulk',
          saleUnit: p.unit === 'g' ? 'kg' : 'piece',
          vatBps: 550 as never,
          allergens: [],
          defaultOrigin: null,
          dlcKind: 'DDM',
        },
      },
    });
    drafts.push({
      type: 'supplier_product.created',
      actor,
      payload: {
        supplierProduct: {
          id: spOf(p.id),
          supplierId: p.supplier,
          productId: p.id,
          supplierCode: null,
          gtin: null,
          packSizeGrams: null,
          packSizeUnits: null,
          purchasePriceHtMicros: 0 as never,
        },
      },
    });
    if (p.bin) {
      drafts.push({
        type: 'container.created',
        actor,
        payload: { container: { id: p.bin, qrCode: p.bin, productId: p.id } },
      });
    }
  }
  const supplierOfProduct = new Map(data.meta.products.map((p) => [p.id, p.supplier]));
  let sale: { key: string; id: string; at: string; lines: unknown[] } | null = null;
  let seq = 0;
  const flush = () => {
    if (!sale) return;
    drafts.push({
      type: 'sale.completed',
      actor,
      payload: {
        sale: {
          id: sale.id,
          at: sale.at,
          lines: sale.lines as never,
          totalMicros: 0 as never,
          payments: [],
        },
      },
    });
    sale = null;
  };
  for (const r of data.events) {
    const kind = r[0];
    if (kind === 'delivery') {
      const [, date, supplier, product, lot, qty, expiry, expiryKind] = r as [
        string,
        string,
        string,
        string,
        string,
        number,
        string,
        'DLC' | 'DDM',
      ];
      void supplier;
      const deliveryId = `del-${date}-${supplier}`;
      if (
        !drafts.some((d) => d.type === 'delivery.opened' && d.payload.delivery.id === deliveryId)
      ) {
        drafts.push({
          type: 'delivery.opened',
          actor,
          payload: {
            delivery: {
              id: deliveryId,
              supplierId: supplierOfProduct.get(product)!,
              deliveryNoteNumber: deliveryId,
              date,
              status: 'open',
            },
          },
        });
      }
      drafts.push({
        type: 'lot.created',
        actor,
        payload: {
          lot: {
            id: lot,
            productId: product,
            supplierProductId: spOf(product),
            lotNumber: lot,
            internal: false,
            expiry,
            expiryKind,
            origin: null,
            receivedAt: date,
            deliveryId,
          },
        },
      });
      drafts.push({
        type: 'stock.moved',
        actor,
        payload: {
          lotId: lot,
          productId: product,
          quantity: g(qty),
          reason: 'reception',
          refId: deliveryId,
        },
      });
    } else if (kind === 'fill') {
      flush();
      const [, date, bin, , lot, qty] = r as [string, string, string, string, string, number];
      drafts.push({
        type: 'container.filled',
        actor,
        payload: {
          fill: {
            id: `fill-${++seq}`,
            containerId: bin,
            lotId: lot,
            filledAt: `${date}T08:00:00.000Z`,
            quantityGrams: g(qty),
          },
        },
      });
    } else if (kind === 'sale') {
      const [, date, ticket, product, qty, lot] = r as [
        string,
        string,
        number,
        string,
        number,
        string,
      ];
      const key = `${date}#${ticket}`;
      if (!sale || sale.key !== key) {
        flush();
        sale = { key, id: `sale-${key}`, at: `${date}T10:00:00.000Z`, lines: [] };
      }
      sale.lines.push({
        id: `${sale.id}-${sale.lines.length}`,
        productId: product,
        unit: 'kg',
        quantity: g(qty),
        unitPriceMicros: 0,
        priceSnapshotId: 'syn',
        vatBps: 550,
        totalMicros: 0,
        allocations: [{ lotId: lot, quantity: g(qty) }],
      });
      drafts.push({
        type: 'stock.moved',
        actor,
        payload: {
          lotId: lot,
          productId: product,
          quantity: -qty as never,
          reason: 'sale',
          refId: sale.id,
        },
      });
    } else if (kind === 'waste') {
      const [, , product, lot, qty, reason] = r as [string, string, string, string, number, string];
      drafts.push({
        type: 'stock.moved',
        actor,
        payload: {
          lotId: lot,
          productId: product,
          quantity: -qty as never,
          reason: 'loss',
          refId: null,
          note: reason,
        },
      });
    }
  }
  flush();
  for (let i = 0; i < drafts.length; i += 2000) await store.appendMany(drafts.slice(i, i + 2000));
}
