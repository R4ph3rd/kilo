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

/** French sentence of an audit item: per check, and per case for the check that has several. */
export function itemText(item: AuditItem): string {
  const m = item.message;
  switch (item.check) {
    case 'sequence':
      return t(
        /missing seq/.test(m)
          ? 'compliance.found.sequence.missing'
          : 'compliance.found.sequence.other',
      );
    case 'signature':
      if (/unsigned|carry no signature/.test(m)) return t('compliance.found.signature.unsigned');
      if (/no key is registered/.test(m)) return t('compliance.found.signature.nokey');
      if (/does not verify/.test(m)) return t('compliance.found.signature.invalid');
      return t('compliance.found.signature.other');
    default:
      return t(`compliance.found.${item.check}`);
  }
}

/**
 * One row per check: fail when an item is blocking, warning when only warnings, else ok.
 * The detail is French (explanation, count, one sentence per kind of item). The core English
 * messages are kept apart in `technical`, shown only behind « Détail technique ».
 */
export function rowOf(check: AuditCheck, items: AuditItem[]) {
  const mine = items.filter((i) => i.check === check);
  const blocking = mine.filter((i) => i.severity === 'blocking');
  const status = blocking.length > 0 ? 'fail' : mine.length > 0 ? 'warning' : 'ok';
  const shown = blocking.length > 0 ? blocking : mine;
  const technical = mine.map((i) => i.message);
  const explanation = t(`compliance.check.${check}.why`);
  const sentences = [...new Set(shown.map(itemText))].slice(0, SHOWN);
  const detail =
    mine.length === 0
      ? `${explanation} ${t('compliance.audit.clean')}`
      : [explanation, t('compliance.audit.count', { count: mine.length }), ...sentences].join(' ');
  return { check, status, detail, technical } as const;
}

/** Chain audit: runs `kilo.auditChain()` (read only) and lists blocking and warning items. */
export function AuditPanel() {
  const { kilo } = useServices();
  const [result, setResult] = useState<AuditResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<AuditCheck | null>(null);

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
                  action={
                    row.technical.length > 0 ? (
                      <Button
                        variant="ghost"
                        onClick={() => setOpen(open === c ? null : c)}
                        data-testid={`audit-tech-${c}`}
                      >
                        {open === c
                          ? t('compliance.audit.techHide')
                          : t('compliance.audit.techShow')}
                      </Button>
                    ) : undefined
                  }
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
        {result && open && (
          <Panel title={t('compliance.audit.techTitle', { name: t(`compliance.check.${open}`) })}>
            <Stack gap={2} data-testid="audit-technical">
              {rowOf(open, result.items).technical.map((m, i) => (
                <small key={i} className="caption">
                  {m}
                </small>
              ))}
            </Stack>
          </Panel>
        )}
        <Button variant="primary" icon="check" disabled={!kilo || busy} onClick={() => void run()}>
          {result ? t('compliance.audit.rerun') : t('compliance.audit.run')}
        </Button>
      </Stack>
    </Panel>
  );
}
