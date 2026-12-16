import { Banner, Stack, StatCard } from '@kilo/design-system';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { frDateTime } from '../../lib/format';
import { ArchivesPanel } from './ArchivesPanel';
import { AuditPanel } from './AuditPanel';
import { ClosureHistory } from './ClosureHistory';
import { ClosuresPanel } from './ClosuresPanel';
import { TechJournal } from './TechJournal';

/** Conformité (manager): audit of the chain, closures, technical journal and server archives. */
export function ComplianceScreen() {
  const { signerState } = useServices();
  const key = useKiloQuery((k) => k.deviceKey(), []);
  return (
    <Stack gap={6}>
      {signerState === 'unavailable' && (
        <Banner tone="danger" title={t('compliance.signer.missing')}>
          {t('compliance.signer.missingBody')}
        </Banner>
      )}
      <StatCard
        label={t('compliance.key.label')}
        value={key ? t('compliance.key.registered') : t('compliance.key.none')}
        detail={key ? t('compliance.key.since', { at: frDateTime(key.registeredAt) }) : undefined}
        tone={key ? 'leaf' : 'amber'}
      />
      <AuditPanel />
      <ClosuresPanel />
      <ClosureHistory />
      <TechJournal />
      <ArchivesPanel />
    </Stack>
  );
}
