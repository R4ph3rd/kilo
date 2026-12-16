import { Button, Stack } from '@kilo/design-system';
import { t } from '../../i18n';
import { startRestore } from './restoreSession';

/** First-run action next to normal pairing: opens the restore flow. */
export function RestoreEntry() {
  return (
    <Stack gap={2}>
      <small className="caption">{t('restore.entry.hint')}</small>
      <Button variant="secondary" icon="sync" onClick={startRestore}>
        {t('restore.entry.action')}
      </Button>
    </Stack>
  );
}
