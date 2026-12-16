import { ProvisionalNotice } from '@kilo/design-system';
import { t } from '../i18n';
import { isPlainHttpLan } from './lanHttp';

/** Compact M6-6 notice shown while the entered server address is plain http on the store LAN. */
export function LanHttpNotice({ url }: { url: string }) {
  if (!isPlainHttpLan(url)) return null;
  return (
    <ProvisionalNotice title={t('lanHttp.title')} compact>
      {t('lanHttp.body')}
    </ProvisionalNotice>
  );
}
