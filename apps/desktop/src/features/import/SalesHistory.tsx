// Read-only view of the former till's history. FISCAL: these figures are statistics; they are
// shown here only and never added to X, Z or closure screens.
import {
  Banner,
  DataTable,
  EmptyState,
  eur,
  KeyValueList,
  Panel,
  Stack,
} from '@kilo/design-system';
import type { Kilo } from '@kilo/db';
import { useKiloQuery } from '../../app/services';
import { t } from '../../i18n';
import { fmtQty, frDate } from '../../lib/format';
import { Provisional } from '../Provisional';
import { sourceLabel } from './common';
import { frMonth } from './months';

const TOP = 20;

const read = async (k: Kilo) => ({
  history: await k.queries.importedSalesHistory(),
  sources: [...new Set([...(await k.state()).salesHistory.values()].map((d) => d.source))].sort(),
});

export function SalesHistory() {
  const data = useKiloQuery(read);
  if (!data) return null;
  const { history, sources } = data;
  return (
    <Stack gap={4} data-testid="sales-history">
      <h2 className="title">{t('import.history.title')}</h2>
      <Banner tone="info" title={t('import.history.notice')} />
      <Provisional id="m101" />
      {history.from === null || history.to === null ? (
        <EmptyState icon="list" title={t('import.history.empty')}>
          {t('import.history.empty.body')}
        </EmptyState>
      ) : (
        <>
          <Panel title={t('import.history.summary')}>
            <KeyValueList
              items={[
                {
                  key: 'source',
                  label: t('import.source.label'),
                  value: sources.map(sourceLabel).join(', '),
                },
                {
                  key: 'period',
                  label: t('import.sales.period'),
                  value: t('import.sales.period.range', {
                    from: frDate(history.from),
                    to: frDate(history.to),
                  }),
                },
                {
                  key: 'total',
                  label: t('import.sales.total'),
                  value: eur(history.totalTtcMicros),
                  emphasis: true,
                },
                ...(history.supersededDays.length > 0
                  ? [
                      {
                        key: 'superseded',
                        label: t('import.history.superseded'),
                        value: String(history.supersededDays.length),
                      },
                    ]
                  : []),
              ]}
            />
          </Panel>
          <Panel title={t('import.sales.months')}>
            <DataTable
              columns={[
                { key: 'month', label: t('import.col.month') },
                { key: 'days', label: t('import.col.days'), num: true },
                { key: 'tickets', label: t('import.col.tickets'), num: true },
                { key: 'amount', label: t('import.sales.total'), num: true },
              ]}
              rows={history.months.map((m) => ({
                month: frMonth(m.month),
                days: m.days,
                tickets: m.ticketCount || '',
                amount: eur(m.totalTtcMicros),
              }))}
            />
          </Panel>
          <Panel title={t('import.history.top')}>
            <DataTable
              columns={[
                { key: 'label', label: t('import.col.label') },
                { key: 'quantity', label: t('import.field.quantity'), num: true },
                { key: 'amount', label: t('import.col.amount'), num: true },
              ]}
              rows={history.products.slice(0, TOP).map((p) => ({
                label: p.label,
                quantity: fmtQty(p.quantity, p.unit),
                amount: eur(p.totalTtcMicros),
              }))}
            />
          </Panel>
        </>
      )}
    </Stack>
  );
}
