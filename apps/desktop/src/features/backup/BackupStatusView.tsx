import type { BackupStatus } from '@kilo/core';
import { Banner, Panel, Stack } from '@kilo/design-system';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { frDateTime } from '../../lib/format';
import { useBackupStatus } from './backupStatus';

const sentence = (s: BackupStatus): string =>
  s.lastSuccessAt
    ? t('backup.last', { date: frDateTime(s.lastSuccessAt), folder: s.folder ?? '' })
    : t('backup.pending', { folder: s.folder ?? '' });

const failure = (s: BackupStatus): string =>
  s.errorCode ? t('backup.failed', { code: s.errorCode }) : t('backup.failedNoCode');

function Lines({ status }: { status: BackupStatus }) {
  return (
    <Stack gap={2}>
      {status.lastResult === 'failed' && <Banner tone="warning" title={failure(status)} />}
      <small className="caption">{sentence(status)}</small>
    </Stack>
  );
}

/** « Tout est prêt »: where the backups go. */
export function BackupLine() {
  const status = useBackupStatus();
  return status && <Lines status={status} />;
}

function ManagerBackupPanel() {
  const status = useBackupStatus();
  return (
    status && (
      <Panel raised title={t('backup.title')} data-testid="backup-status">
        <Lines status={status} />
      </Panel>
    )
  );
}

/** Réglages, manager only. */
export function BackupPanel() {
  const { session } = useServices();
  return session.user?.role === 'manager' ? <ManagerBackupPanel /> : null;
}
