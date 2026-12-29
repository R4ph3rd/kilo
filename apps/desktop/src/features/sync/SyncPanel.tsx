import { Banner, Button, Inline, Panel, Stack, TextField } from '@kilo/design-system';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { PairingForm } from './PairingForm';

/** Réglages > Synchronisation: pair or unpair this device, show its identity. */
export function SyncPanel() {
  const { syncSettings, identity, paired, unpair, syncConfigured, syncNow, sync } = useServices();
  const [notice, setNotice] = useState<'paired' | 'unpaired' | null>(null);
  const stateText = t(`sync.state.${sync.needsUpdate ? 'needsUpdate' : sync.state}`);
  return (
    <Panel raised title={t('settings.sync.title')}>
      <Stack gap={4}>
        {notice === 'paired' && <Banner tone="success" title={t('settings.sync.pair.done')} />}
        {notice === 'unpaired' && <Banner tone="info" title={t('settings.sync.unpaired')} />}
        {!paired && notice !== 'unpaired' && (
          <Banner tone="info" title={t('settings.sync.notConfigured')} />
        )}
        {identity && (
          <>
            <TextField label={t('settings.sync.storeIdShown')} readOnly value={identity.storeId} />
            <TextField
              label={t('settings.sync.deviceIdShown')}
              hint={paired ? undefined : t('settings.sync.deviceIdHint')}
              readOnly
              value={identity.deviceId}
            />
          </>
        )}
        {paired ? (
          <>
            <TextField label={t('settings.sync.serverUrl')} readOnly value={syncSettings.url} />
            <small className="caption">{t('settings.sync.tokenScope')}</small>
            <small className="caption">
              {t('settings.sync.state', { state: stateText, pending: sync.pending })}
            </small>
            <Inline justify="end">
              <Button
                variant="ghost"
                onClick={() => {
                  unpair();
                  setNotice('unpaired');
                }}
              >
                {t('settings.sync.unpair')}
              </Button>
              <Button
                variant="secondary"
                icon="sync"
                disabled={!syncConfigured}
                onClick={() => void syncNow()}
              >
                {t('settings.sync.now')}
              </Button>
            </Inline>
          </>
        ) : (
          <PairingForm onPaired={() => setNotice('paired')} />
        )}
      </Stack>
    </Panel>
  );
}
