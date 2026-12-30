import { Banner, Button, Inline, Panel, SearchField, Stack } from '@kilo/design-system';
import type { Product, SupplierProduct } from '@kilo/core';
import { useState } from 'react';
import { t } from '../../i18n';
import { matchesName } from '../../lib/search';
import { packLabel } from './model';

export interface NameHit {
  product: Product;
  /** Reference of the delivery supplier, or null when the product is new for this supplier. */
  sp: SupplierProduct | null;
}

const MAX_HITS = 20;

export interface NameSearchProps {
  products: Map<string, Product>;
  supplierProducts: Map<string, SupplierProduct>;
  supplierId: string;
  supplierName: string;
  /** A scanned code is waiting: the chosen product gets it. */
  linksCode?: boolean;
  onPick: (hit: NameHit) => void;
  onCreate: (name: string) => void;
  onClose: () => void;
  /** The choice is being written. */
  busy?: boolean;
}

/**
 * Search by product name in the catalogue (accent and case insensitive), for a parcel whose code
 * is unknown, unreadable, rejected or typed by hand. The caller links the scanned code to the
 * picked product when it can; « create » opens the product form with the typed name.
 */
export function NameSearch({
  products,
  supplierProducts,
  supplierId,
  supplierName,
  linksCode = false,
  onPick,
  onCreate,
  onClose,
  busy = false,
}: NameSearchProps) {
  const [query, setQuery] = useState('');
  const hits: NameHit[] = [];
  if (query.trim() !== '') {
    for (const product of [...products.values()].sort((a, b) =>
      a.name.localeCompare(b.name, 'fr'),
    )) {
      if (!matchesName(product.name, query)) continue;
      const own = [...supplierProducts.values()].filter(
        (sp) => sp.productId === product.id && sp.supplierId === supplierId,
      );
      if (own.length === 0) hits.push({ product, sp: null });
      for (const sp of own) hits.push({ product, sp });
    }
  }
  const shown = hits.slice(0, MAX_HITS);
  const name = query.trim();
  return (
    <Panel raised data-testid="name-search">
      <Stack gap={3}>
        <Inline justify="between" align="center">
          <b className="heading">{t('receiving.search.title')}</b>
          <Button disabled={busy} variant="ghost" onClick={onClose}>
            {t('receiving.search.close')}
          </Button>
        </Inline>
        <SearchField
          disabled={busy}
          placeholder={t('receiving.search.field')}
          value={query}
          autoFocus
          onChange={(e) => setQuery(e.target.value)}
        />
        <small className="caption">{t('receiving.search.hint')}</small>
        {name !== '' && shown.length === 0 && (
          <Banner tone="info" title={t('receiving.search.none')} />
        )}
        <Stack gap={2}>
          {shown.map((h) => (
            <Button
              disabled={busy}
              key={`${h.product.id}:${h.sp?.id ?? 'new'}`}
              variant="secondary"
              block
              size="lg"
              onClick={() => onPick(h)}
            >
              {h.sp
                ? `${h.product.name} · ${packLabel(h.sp, h.product)}`
                : `${h.product.name} · ${t('receiving.search.newForSupplier', { supplier: supplierName })}`}
            </Button>
          ))}
        </Stack>
        <small className="caption">
          {t(linksCode ? 'receiving.search.withCode' : 'receiving.search.noCode')}
        </small>
        <Inline justify="end">
          <Button disabled={busy} variant="secondary" icon="plus" onClick={() => onCreate(name)}>
            {name === ''
              ? t('receiving.search.createEmpty')
              : t('receiving.search.create', { name })}
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}
