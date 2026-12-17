import { Dialog, ProvisionalNotice } from '@kilo/design-system';
import { t } from '../i18n';

/** Phase 2 placeholder (D2): nothing is sent anywhere. Shown for « Commander » and « Se connecter ». */
export function NoticeDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      info
      title={t('notice.title')}
      closeLabel={t('notice.close')}
      onCancel={onClose}
      data-testid="notice-dialog"
    >
      <ProvisionalNotice
        title={t('provisional.title')}
        tag={t('provisional.tag')}
        data-testid="provisional-m9"
      >
        {t('notice.body')}
      </ProvisionalNotice>
    </Dialog>
  );
}
