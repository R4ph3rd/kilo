import { Button, Panel, Stack } from '@kilo/design-system';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { PairingForm } from './PairingForm';

/** Unpaired device without events: pair with a server now, or work offline only. */
export function FirstRunScreen() {
  const { chooseOffline } = useServices();
  const [pairing, setPairing] = useState(false);
  return (
    <Stack gap={6}>
      <h1 className="display-lg">{t('auth.firstRun.title')}</h1>
      <Panel raised>
        {pairing ? (
          <Stack gap={4}>
            <PairingForm />
            <Button variant="ghost" icon="arrow-left" onClick={() => setPairing(false)}>
              {t('auth.firstRun.back')}
            </Button>
          </Stack>
        ) : (
          <Stack gap={3}>
            <b className="heading">{t('auth.firstRun.intro')}</b>
            <Button size="xl" block variant="primary" icon="sync" onClick={() => setPairing(true)}>
              {t('auth.firstRun.pair')}
            </Button>
            <Button size="xl" block variant="secondary" onClick={chooseOffline}>
              {t('auth.firstRun.offline')}
            </Button>
            <small className="caption">{t('auth.firstRun.offlineHint')}</small>
          </Stack>
        )}
      </Panel>
    </Stack>
  );
}
