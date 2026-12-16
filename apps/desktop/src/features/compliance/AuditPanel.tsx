import { AuditCheckRow, AuditList, Banner, Button, Panel, Stack } from '@kilo/design-system';
import type { AuditCheck, AuditItem, AuditResult } from '@kilo/core';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';

export const AUDIT_CHECKS: readonly AuditCheck[] = [
  'hash',
  'sequence',
  'chain',
  'ticket_numbering',
  'ticket_chain',
  'z_totals',
  'period_totals',
  'grand_totals',
  'signature',
  'jet',
  'corrections',
  'event_type',
];

const SHOWN = 3;

/**
 * One row per check: fail when an item is blocking, warning when only warnings, else ok.
 * The detail is the French explanation of the check, then the core messages as technical detail.
 */
export function rowOf(check: AuditCheck, items: AuditItem[]) {
  const mine = items.filter((i) => i.check === check);
  const blocking = mine.filter((i) => i.severity === 'blocking');
  const status = blocking.length > 0 ? 'fail' : mine.length > 0 ? 'warning' : 'ok';
  const shown = (blocking.length > 0 ? blocking : mine).slice(0, SHOWN).map((i) => i.message);
  const more = mine.length - shown.length;
  const explanation = t(`compliance.check.${check}.why`);
  const detail =
    mine.length === 0
      ? `${explanation} ${t('compliance.audit.clean')}`
      : [
          explanation,
          t('compliance.audit.count', { count: mine.length }),
          t('compliance.audit.technical', {
            detail: [
              ...shown,
              ...(more > 0 ? [t('compliance.audit.more', { count: more })] : []),
            ].join(' · '),
          }),
        ].join(' ');
  return { check, status, detail } as const;
}

/** Chain audit: runs `kilo.auditChain()` (read only) and lists blocking and warning items. */
export function AuditPanel() {
  const { kilo } = useServices();
  const [result, setResult] = useState<AuditResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (!kilo) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await kilo.auditChain());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const blocking = result?.items.filter((i) => i.severity === 'blocking').length ?? 0;
  const warnings = (result?.items.length ?? 0) - blocking;

  return (
    <Panel raised title={t('compliance.audit.title')} data-testid="audit-panel">
      <Stack gap={4}>
        <small className="caption">{t('compliance.audit.intro')}</small>
        {error && <Banner tone="danger" title={error} />}
        {result && (
          <Banner
            tone={result.ok ? (warnings > 0 ? 'warning' : 'success') : 'danger'}
            title={
              result.ok
                ? t('compliance.audit.ok', { warnings })
                : t('compliance.audit.fail', { blocking, warnings })
            }
          />
        )}
        {result && (
          <AuditList aria-label={t('compliance.audit.listLabel')} data-testid="audit-list">
            {AUDIT_CHECKS.map((c) => {
              const row = rowOf(c, result.items);
              return (
                <AuditCheckRow
                  key={c}
                  name={t(`compliance.check.${c}`)}
                  status={row.status}
                  detail={row.detail}
                  labels={{
                    ok: t('compliance.status.ok'),
                    warning: t('compliance.status.warning'),
                    fail: t('compliance.status.fail'),
                  }}
                  data-testid={`audit-${c}`}
                />
              );
            })}
          </AuditList>
        )}
        <Button variant="primary" icon="check" disabled={!kilo || busy} onClick={() => void run()}>
          {result ? t('compliance.audit.rerun') : t('compliance.audit.run')}
        </Button>
      </Stack>
    </Panel>
  );
}
