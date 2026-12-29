import { Button, Inline, Panel, Stack } from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import { isMobileApp, MobileScan } from '../installer/MobileScan';
import { InstallerScreen } from '../installer/InstallerScreen';
import { startJoin } from '../join/joinSession';
import { RestoreEntry } from '../restore/RestoreEntry';
import { PairingForm } from './PairingForm';

/** Unpaired device: pairing with a server (online, once) comes before anything else. */
export function FirstRunScreen() {
  const [installing, setInstalling] = useState(false);
  if (installing) return <InstallerScreen onClose={() => setInstalling(false)} />;
  return (
    <Stack gap={6}>
      <h1 className="display-lg">{t('auth.firstRun.title')}</h1>
      {isMobileApp() && <MobileScan />}
      <Inline justify="start">
        <Button
          variant={isMobileApp() ? 'secondary' : 'primary'}
          size="lg"
          icon="plus"
          onClick={startJoin}
        >
          {t('join.open')}
        </Button>
      </Inline>
      <Panel raised>
        <Stack gap={4}>
          <b className="heading">{t('auth.firstRun.intro')}</b>
          <PairingForm secondary />
          <RestoreEntry />
        </Stack>
      </Panel>
      <Inline justify="start">
        <Button variant="secondary" icon="settings" onClick={() => setInstalling(true)}>
          {t('installer.open')}
        </Button>
      </Inline>
    </Stack>
  );
}
