import { Badge, DataTable, EmptyState, Panel, eur } from '@kilo/design-system';
import { useKiloQuery } from '../../app/services';
import { t } from '../../i18n';
import { frDate, frDateTime } from '../../lib/format';

/** Z, month and year closures of this device, newest first, with their signature status. */
export function ClosureHistory() {
  const closures = useKiloQuery((k) => k.closures(), []);
  const list = [...(closures ?? [])].reverse();
  return (
    <Panel raised title={t('compliance.history.title')} data-testid="closure-history">
      {list.length === 0 ? (
        <EmptyState icon="lock" title={t('compliance.history.none.title')}>
          {t('compliance.history.none.body')}
        </EmptyState>
      ) : (
        <DataTable
          caption={t('compliance.history.title')}
          columns={[
            { key: 'kind', label: t('compliance.col.kind') },
            { key: 'period', label: t('compliance.col.period') },
            { key: 'at', label: t('compliance.col.closedAt') },
            { key: 'tickets', label: t('compliance.col.tickets'), num: true },
            { key: 'total', label: t('compliance.col.total'), num: true },
            { key: 'signed', label: t('compliance.col.signature') },
          ]}
          rows={list.map((c) => ({
            kind: t(`compliance.kind.${c.kind}`),
            period: c.kind === 'day' ? frDate(c.period) : c.period,
            at: (
              <>
                {frDateTime(c.at)}
                {c.late && <Badge tone="amber">{t('compliance.history.late')}</Badge>}
              </>
            ),
            tickets: c.salesCount,
            total: eur(c.totalMicros),
            signed: c.signed ? (
              <Badge tone="leaf" icon="check">
                {t('compliance.history.signed')}
              </Badge>
            ) : (
              <Badge tone="amber" icon="alert">
                {t('compliance.history.unsigned')}
              </Badge>
            ),
          }))}
        />
      )}
    </Panel>
  );
}
