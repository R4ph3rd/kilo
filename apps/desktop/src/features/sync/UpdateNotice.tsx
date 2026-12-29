import { Banner } from '@kilo/design-system';
import { useSync } from '../../app/sync';
import { t } from '../../i18n';

/** Shown on every device while some store data needs a newer app version. Blocks nothing. */
export function UpdateNotice() {
  const { needsUpdate } = useSync();
  if (!needsUpdate) return null;
  return (
    <Banner tone="warning" title={t('sync.needsUpdate.title')} data-testid="needs-update">
      {t('sync.needsUpdate.body')}
    </Banner>
  );
}
