import { Banner, Button, Dialog, Stack, StatCard, Toast } from '@kilo/design-system';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { Provisional } from '../Provisional';
import { frDateTime } from '../../lib/format';
import { ArchivesPanel } from './ArchivesPanel';
import { AuditPanel } from './AuditPanel';
import { ClosureHistory } from './ClosureHistory';
import { ClosuresPanel } from './ClosuresPanel';
import { TechJournal } from './TechJournal';

/** Conformité (manager): audit of the chain, closures, technical journal and server archives. */
export function ComplianceScreen() {
  const { signerState, createSigningKey } = useServices();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  const create = async () => {
    setBusy(true);
    const ok = await createSigningKey();
    setBusy(false);
    setAsking(false);
    setFailed(!ok);
    setDone(ok);
  };
  const key = useKiloQuery((k) => k.deviceKey(), []);
  return (
    <Stack gap={6}>
      {signerState === 'unavailable' && (
        <Banner tone="danger" title={t('compliance.signer.missing')}>
          <Stack gap={3}>
            {t('compliance.signer.missingBody')}
            <Button variant="primary" onClick={() => setAsking(true)}>
              {t('compliance.signer.createTitle')}
            </Button>
          </Stack>
        </Banner>
      )}
      {failed && <Banner tone="danger" title={t('compliance.signer.createFailed')} />}
      {done && <Toast>{t('compliance.signer.createDone')}</Toast>}
      {asking && (
        <Dialog
          title={t('compliance.signer.createTitle')}
          confirmLabel={t('compliance.signer.createConfirm')}
          danger
          confirmDisabled={busy}
          onConfirm={() => void create()}
          onCancel={() => setAsking(false)}
        >
          <Stack gap={3}>
            <Provisional id="f4" />
            {t('compliance.signer.createBody')}
          </Stack>
        </Dialog>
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
