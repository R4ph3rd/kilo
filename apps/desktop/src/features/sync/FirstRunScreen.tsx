import { Panel, Stack } from '@kilo/design-system';
import { t } from '../../i18n';
import { RestoreEntry } from '../restore/RestoreEntry';
import { PairingForm } from './PairingForm';

/** Unpaired device: pairing with a server (online, once) comes before anything else. */
export function FirstRunScreen() {
  return (
    <Stack gap={6}>
      <h1 className="display-lg">{t('auth.firstRun.title')}</h1>
      <Panel raised>
        <Stack gap={4}>
          <b className="heading">{t('auth.firstRun.intro')}</b>
          <PairingForm />
          <RestoreEntry />
        </Stack>
      </Panel>
    </Stack>
  );
}
