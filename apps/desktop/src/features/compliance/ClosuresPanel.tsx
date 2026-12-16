import { Banner, Button, DataTable, Dialog, Panel, Stack, Toast } from '@kilo/design-system';
import { KiloError, type Kilo } from '@kilo/db';
import { useEffect, useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { Provisional } from '../Provisional';
import { errorMessage } from '../../lib/errors';
import { frDate } from '../../lib/format';

const TOAST_MS = 4000;

type OpenPeriod = Awaited<ReturnType<Kilo['openPeriods']>>[number];

/** French reason a period cannot be closed yet, or null when it can. */
export function whyNot(p: OpenPeriod): string | null {
  if (!p.ended) return t('compliance.close.notEnded', { period: p.period });
  if (p.missingZDates.length > 0)
    return t('compliance.close.missingZ', {
      dates: p.missingZDates.map((d) => frDate(d)).join(', '),
    });
  if (p.missingMonths.length > 0)
    return t('compliance.close.missingMonths', { months: p.missingMonths.join(', ') });
  return null;
}

/** Refusal of a closure in French, with the days or months still to close. */
export function closureError(e: unknown): string {
  if (e instanceof KiloError && e.data?.dates && e.data.dates.length > 0) {
    const list = e.data.dates.map((d) => (d.length === 10 ? frDate(d) : d)).join(', ');
    if (e.code === 'missing_z') return t('compliance.close.missingZ', { dates: list });
    if (e.code === 'months_not_closed')
      return t('compliance.close.missingMonths', { months: list });
  }
  return errorMessage(e);
}

/** Month and year closures still to do, with the close action behind a confirmation dialog. */
export function ClosuresPanel() {
  const { kilo, signerState } = useServices();
  const periods = useKiloQuery((k) => k.openPeriods(), []);
  const [asking, setAsking] = useState<OpenPeriod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const close = async (p: OpenPeriod) => {
    if (!kilo) return;
    setBusy(true);
    setError(null);
    try {
      if (p.kind === 'month') await kilo.closeMonth(p.period);
      else await kilo.closeYear(p.period);
      setNotice(t(`compliance.close.done.${p.kind}`, { period: p.period }));
    } catch (e) {
      setError(closureError(e));
    } finally {
      setBusy(false);
      setAsking(null);
    }
  };

  const rows = (periods ?? []).map((p) => {
    const reason = whyNot(p);
    return {
      period: p.period,
      kind: t(`compliance.kind.${p.kind}`),
      state: reason ?? t('compliance.close.ready'),
      action: (
        <Button
          variant={reason ? 'ghost' : 'secondary'}
          icon="lock"
          disabled={busy || reason !== null || signerState !== 'ready'}
          onClick={() => setAsking(p)}
        >
          {t(`compliance.close.action.${p.kind}`, { period: p.period })}
        </Button>
      ),
    };
  });

  return (
    <Panel raised title={t('compliance.close.title')} data-testid="closures-panel">
      <Stack gap={4}>
        <Provisional id="f1" />
        {notice && <Toast>{notice}</Toast>}
        {error && (
          <Banner tone="danger" title={t('compliance.close.refused')}>
            {error}
          </Banner>
        )}
        <small className="caption">{t('compliance.close.intro')}</small>
        {rows.length === 0 ? (
          <small className="caption">{t('compliance.close.none')}</small>
        ) : (
          <DataTable
            caption={t('compliance.close.title')}
            columns={[
              { key: 'kind', label: t('compliance.col.kind') },
              { key: 'period', label: t('compliance.col.period') },
              { key: 'state', label: t('compliance.col.state') },
              { key: 'action', label: '' },
            ]}
            rows={rows}
          />
        )}
      </Stack>
      {asking && (
        <Dialog
          title={t(`compliance.close.confirm.${asking.kind}`, { period: asking.period })}
          confirmLabel={t(`compliance.close.action.${asking.kind}`, { period: asking.period })}
          cancelLabel={t('common.cancel')}
          danger
          confirmDisabled={busy}
          onConfirm={() => void close(asking)}
          onCancel={() => setAsking(null)}
        >
          {t('compliance.close.confirmBody')}
        </Dialog>
      )}
    </Panel>
  );
}
