import {
  ActionFeedback,
  Banner,
  Button,
  Inline,
  KeyValueList,
  Panel,
  Stack,
} from '@kilo/design-system';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { SOFTWARE_VERSION } from '../../app/version';
import { t } from '../../i18n';
import { useUpdates } from './context';

/** Réglages « Mises à jour » (manager, Windows desktop app). A failed check says nothing. */
export function UpdatePanel() {
  const { session } = useServices();
  const { supported, update, error, check, requestInstall } = useUpdates();
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState<string | undefined>();
  if (!supported || session.user?.role !== 'manager') return null;
  const run = async () => {
    setBusy(true);
    setCurrent(undefined);
    const status = await check();
    setBusy(false);
    if (status === 'current') setCurrent(t('update.upToDate'));
  };
  return (
    <Panel raised title={t('update.title')} data-testid="update-panel">
      <Stack gap={4}>
        <KeyValueList
          items={[{ key: 'version', label: t('about.version'), value: SOFTWARE_VERSION }]}
        />
        {error && <Banner tone="danger" title={error} />}
        {update && (
          <Banner
            tone="info"
            title={t('update.available', { version: update.version })}
            action={
              <Button variant="secondary" onClick={requestInstall}>
                {t('update.install')}
              </Button>
            }
          />
        )}
        <Inline>
          <Button variant="secondary" icon="sync" disabled={busy} onClick={() => void run()}>
            {t(busy ? 'update.checking' : 'update.check')}
          </Button>
        </Inline>
        <ActionFeedback message={current} onDismiss={() => setCurrent(undefined)} />
      </Stack>
    </Panel>
  );
}
