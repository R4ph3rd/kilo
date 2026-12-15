import { Banner, Button } from '@kilo/design-system';
import { useServices } from '../../app/services';
import { t } from '../../i18n';

/** Local database failure with a retry; shown before and after sign-in. */
export function StorageError() {
  const { error, retry } = useServices();
  if (!error) return null;
  return (
    <Banner
      tone="danger"
      title={t('storage.error.title')}
      action={<Button onClick={retry}>{t('storage.error.retry')}</Button>}
    >
      {t('storage.error.body', { reason: error })}
    </Banner>
  );
}
