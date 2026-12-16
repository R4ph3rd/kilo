import {
  AuditCheckRow,
  AuditList,
  Banner,
  Button,
  Inline,
  Panel,
  ProvisionalNotice,
  Select,
  Stack,
  StatCard,
  StepIndicator,
} from '@kilo/design-system';
import { auditEvents, type AuditResult } from '@kilo/core';
import { useEffect, useMemo, useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { frDate, frDateTime } from '../../lib/format';
import { AUDIT_CHECKS, rowOf } from '../compliance/AuditPanel';
import { PairingForm } from '../sync/PairingForm';
import { endRestore } from './restoreSession';
import { summarize, type RestoreSummary } from './summary';

const STEPS = ['pair', 'pull', 'check', 'signin'] as const;

/**
 * Restore a blank workstation from the cloud backup: pair, pull the whole store (the sync engine
 * does it), audit the pulled chain, then sign in. Nothing is ever deleted: a failure keeps what
 * was pulled and offers a retry. M5-1 (placeholder): this workstation is a new register.
 */
export function RestoreScreen() {
  const { paired, store, identity, sync, syncNow, version, recordRestoreChoice } = useServices();
  const [received, setReceived] = useState(0);
  const [audit, setAudit] = useState<{ result: AuditResult; summary: RestoreSummary } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [replaced, setReplaced] = useState('');
  const [journaled, setJournaled] = useState<string | null>(null);
  const [journalFailed, setJournalFailed] = useState(false);

  const pulled = paired && sync.lastSyncAt !== undefined;
  const failed = paired && sync.lastSyncAt === undefined && sync.state === 'offline';
  const deviceId = identity?.deviceId ?? '';
  const progress = sync.receivedTotal ?? received;

  // Progress: the events the local log holds, which grows as the engine imports pages.
  useEffect(() => {
    if (!paired || !store) return;
    let alive = true;
    void store.all().then((all) => {
      if (alive) setReceived(all.length);
    });
    return () => {
      alive = false;
    };
  }, [paired, store, version]);

  // Local chain audit once a pull cycle completed. Read only.
  useEffect(() => {
    if (!pulled || !store) return;
    let alive = true;
    void store.all().then(async (all) => {
      const result = await auditEvents(all);
      if (alive) setAudit({ result, summary: summarize(all, deviceId) });
    });
    return () => {
      alive = false;
    };
  }, [pulled, store, sync.lastSyncAt, attempt, deviceId]);

  const refused = sync.rejected ?? 0;
  const blocking = audit?.result.items.filter((i) => i.severity === 'blocking').length ?? 0;
  const warnings = (audit?.result.items.length ?? 0) - blocking;
  const blocked = refused > 0 || blocking > 0;
  const step = !paired ? 0 : !audit ? 1 : blocked ? 2 : 3;

  const options = useMemo(
    () => [
      { value: '', label: t('restore.replace.none') },
      ...(audit?.summary.others ?? []).map((r) => ({
        value: r.deviceId,
        label: t('restore.replace.option', {
          device: r.deviceId,
          count: r.events,
          last: frDateTime(r.lastAt),
        }),
      })),
    ],
    [audit],
  );

  const retry = () => {
    setAudit(null);
    setAttempt((n) => n + 1);
    void syncNow();
  };

  const saveChoice = async () => {
    setJournalFailed(false);
    if (await recordRestoreChoice(replaced)) setJournaled(replaced);
    else setJournalFailed(true);
  };

  return (
    <Stack gap={6}>
      <h1 className="display-lg">{t('restore.title')}</h1>
      <ProvisionalNotice title={t('restore.provisional.title')} tag={t('restore.provisional.tag')}>
        {t('restore.provisional.body')}
      </ProvisionalNotice>
      <StepIndicator steps={STEPS.map((s) => t(`restore.step.${s}`))} current={step} />

      {!paired && (
        <Panel raised title={t('restore.form.title')}>
          <Stack gap={4}>
            <b className="heading">{t('restore.form.when')}</b>
            <small className="caption">{t('restore.form.what')}</small>
            <PairingForm />
            <Inline justify="start">
              <Button variant="ghost" onClick={endRestore}>
                {t('restore.form.back')}
              </Button>
            </Inline>
          </Stack>
        </Panel>
      )}

      {paired && !pulled && (
        <Panel raised title={t('restore.pull.title')}>
          <Stack gap={4}>
            {failed ? (
              <Banner
                tone="danger"
                title={t(sync.conflict ? 'restore.pull.conflict' : 'restore.pull.failed')}
              >
                {t('restore.pull.failedBody', { count: progress })}
              </Banner>
            ) : (
              <Banner tone="info" title={t('restore.pull.running')}>
                {t('restore.pull.progress', { count: progress })}
              </Banner>
            )}
            {failed && (
              <Inline justify="end">
                <Button variant="primary" icon="sync" onClick={retry}>
                  {t('restore.retry')}
                </Button>
              </Inline>
            )}
          </Stack>
        </Panel>
      )}

      {pulled && !audit && (
        <Banner tone="info" title={t('restore.check.running')}>
          {t('restore.pull.progress', { count: progress })}
        </Banner>
      )}

      {audit && (
        <Panel raised title={t('restore.summary.title')} data-testid="restore-summary">
          <Stack gap={4}>
            <Inline gap={4}>
              <StatCard
                label={t('restore.summary.products')}
                value={String(audit.summary.products)}
              />
              <StatCard label={t('restore.summary.lots')} value={String(audit.summary.lots)} />
              <StatCard
                label={t('restore.summary.stockLines')}
                value={String(audit.summary.stockLines)}
              />
              <StatCard
                label={t('restore.summary.tickets')}
                value={String(audit.summary.tickets)}
              />
            </Inline>
            <small className="caption">
              {audit.summary.lastClosure
                ? t('restore.summary.lastClosure', { day: frDate(audit.summary.lastClosure) })
                : t('restore.summary.noClosure')}
              {' · '}
              {t('restore.summary.events', { count: received })}
            </small>
            {refused > 0 && (
              <Banner tone="danger" title={t('restore.check.refused', { count: refused })}>
                {t('restore.check.refusedBody')}
              </Banner>
            )}
            <Banner
              tone={blocking > 0 ? 'danger' : warnings > 0 ? 'warning' : 'success'}
              title={
                blocking > 0
                  ? t('compliance.audit.fail', { blocking, warnings })
                  : t('compliance.audit.ok', { warnings })
              }
            >
              {blocked ? t('restore.check.blockedBody') : undefined}
            </Banner>
            <AuditList aria-label={t('compliance.audit.listLabel')} data-testid="restore-audit">
              {AUDIT_CHECKS.map((c) => {
                const row = rowOf(c, audit.result.items);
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
                    data-testid={`restore-audit-${c}`}
                  />
                );
              })}
            </AuditList>
            {blocked && (
              <Inline justify="end">
                <Button variant="primary" icon="sync" onClick={retry}>
                  {t('restore.retry')}
                </Button>
              </Inline>
            )}
          </Stack>
        </Panel>
      )}

      {audit && !blocked && audit.summary.others.length > 0 && (
        <Panel raised title={t('restore.replace.title')}>
          <Stack gap={4}>
            <small className="caption">{t('restore.replace.intro')}</small>
            <Select
              label={t('restore.replace.label')}
              options={options}
              value={replaced}
              disabled={journaled !== null}
              onChange={(e) => setReplaced(e.target.value)}
            />
            {journaled !== null && (
              <Banner tone="success" title={t('restore.replace.done', { device: journaled })} />
            )}
            {journalFailed && <Banner tone="danger" title={t('restore.replace.failed')} />}
            <Inline justify="end">
              <Button
                variant="secondary"
                disabled={replaced === '' || journaled !== null}
                onClick={() => void saveChoice()}
              >
                {t('restore.replace.save')}
              </Button>
            </Inline>
          </Stack>
        </Panel>
      )}

      {audit && !blocked && (
        <Panel raised title={t('restore.done.title')}>
          <Stack gap={4}>
            <small className="caption">{t('restore.done.body')}</small>
            <Inline justify="end">
              <Button variant="primary" icon="log-in" onClick={endRestore}>
                {t('restore.done.continue')}
              </Button>
            </Inline>
          </Stack>
        </Panel>
      )}
    </Stack>
  );
}
