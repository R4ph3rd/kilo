import { Banner } from '@kilo/design-system';
import { t } from '../i18n';
import { useReadsFailing } from './readFailures';

export function ReadFailureNotice() {
  if (!useReadsFailing()) return null;
  return (
    <Banner tone="warning" title={t('app.readFailed.title')}>
      {t('app.readFailed.body')}
    </Banner>
  );
}
