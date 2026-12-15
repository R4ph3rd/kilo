import { DataTable, EmptyState, Panel, Select, Stack, eurPrecise } from '@kilo/design-system';
import { useState } from 'react';
import { useKiloQuery } from '../../app/services';
import { t } from '../../i18n';
import { frDateTime } from '../../lib/format';
import { fmtQty } from '../../lib/format';
import { ppmPercent, type PricingData } from './model';

export function History({ data }: { data: PricingData }) {
  const [productId, setProductId] = useState('');
  const product = data.products.find((p) => p.id === (productId || data.products[0]?.id));
  const id = product?.id ?? '';
  const hist = useKiloQuery(
    async (kilo) =>
      id
        ? {
            id,
            costs: await kilo.queries.costHistory(id),
            prices: await kilo.queries.priceHistory(id),
            weeks: await kilo.queries.marginByWeek(id),
          }
        : null,
    [id],
  );
  if (!product) return null;
  const unit = product.saleUnit === 'kg' ? 'kg' : 'piece';
  const ready = hist && hist.id === id ? hist : null;
  return (
    <Stack gap={4}>
      <Select
        label={t('pricing.calc.product')}
        options={data.products.map((p) => ({ value: p.id, label: p.name }))}
        value={product.id}
        onChange={(e) => setProductId(e.target.value)}
      />
      {!ready ? null : (
        <>
          <Panel title={t('pricing.history.costs')}>
            {ready.costs.length === 0 ? (
              <EmptyState icon="tag" title={t('pricing.history.empty')}>
                {t('pricing.history.emptyBody')}
              </EmptyState>
            ) : (
              <DataTable
                columns={[
                  { key: 'at', label: t('pricing.history.col.date') },
                  { key: 'cost', label: t('pricing.history.col.cost'), num: true },
                  { key: 'status', label: t('pricing.history.col.status') },
                ]}
                rows={ready.costs.map((c) => ({
                  at: frDateTime(c.at),
                  cost: eurPrecise(c.costMicros),
                  status: t(`pricing.status.${c.status}`),
                }))}
              />
            )}
          </Panel>
          <Panel title={t('pricing.history.prices')}>
            <DataTable
              columns={[
                { key: 'at', label: t('pricing.history.col.date') },
                { key: 'price', label: t('pricing.history.col.price'), num: true },
                { key: 'cost', label: t('pricing.history.col.cost'), num: true },
                { key: 'margin', label: t('pricing.history.col.margin'), num: true },
              ]}
              rows={ready.prices.map((p) => ({
                at: frDateTime(p.at),
                price: eurPrecise(p.priceTtcMicros),
                cost: p.costMicros > 0 ? eurPrecise(p.costMicros) : '',
                margin: ppmPercent(p.realMarginPpm),
              }))}
            />
          </Panel>
          <Panel title={t('pricing.history.weeks')}>
            <DataTable
              columns={[
                { key: 'week', label: t('pricing.history.col.week') },
                { key: 'qty', label: t('pricing.history.col.qty'), num: true },
                { key: 'revenue', label: t('pricing.history.col.revenue'), num: true },
                { key: 'margin', label: t('pricing.history.col.margin'), num: true },
              ]}
              rows={ready.weeks.map((w) => ({
                week: w.week,
                qty: fmtQty(w.quantity, unit),
                revenue: eurPrecise(w.revenueHtMicros),
                margin: ppmPercent(w.marginPpm),
              }))}
            />
          </Panel>
        </>
      )}
    </Stack>
  );
}
