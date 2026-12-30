import { ProvisionalNotice } from '@kilo/design-system';
import { t } from '../i18n';

/** Checklist ids of the placeholder decisions shown on screen (docs/plans/post-mvp-checklist.md). */
export type ProvisionalId =
  | 'f1'
  | 'f4'
  | 'f6'
  | 'f11'
  | 'f12'
  | 'm72'
  | 'm8d2'
  | 'm8d7'
  | 'm815'
  | 'm816'
  | 'm93'
  | 'm94'
  | 'm95'
  | 'm101'
  | 'm102'
  | 'm107'
  | 'm108'
  | 'm1010';

/**
 * The design-system notice with the app strings: title and tag, and the one sentence of the
 * decision `id`. Always carries `data-testid="provisional-<id>"`.
 */
export function Provisional({ id, compact = false }: { id: ProvisionalId; compact?: boolean }) {
  return (
    <ProvisionalNotice
      title={t('provisional.title')}
      tag={t('provisional.tag')}
      compact={compact}
      data-testid={`provisional-${id}`}
    >
      {t(`provisional.${id}`)}
    </ProvisionalNotice>
  );
}
