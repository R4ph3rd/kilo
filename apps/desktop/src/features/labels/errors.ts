import { KiloError } from '@kilo/db';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';

/** Names of template fields, from the i18n keys. */
export function fieldNames(fields: string[] | undefined): string {
  return (fields ?? [])
    .map((f) => {
      const key = `labels.field.${f}`;
      const name = t(key);
      return name === key ? f : name;
    })
    .join(', ');
}

/** French sentence for a label failure; falls back to the shared messages. */
export function labelErrorMessage(e: unknown): string {
  if (e instanceof KiloError) {
    if (e.code === 'label_blocked')
      return t('labels.err.blocked', { count: e.data?.jobIds?.length ?? 0 });
    if (e.code === 'template_invalid') {
      const missing = e.data?.missing ?? [];
      if (missing.length > 0)
        return t('labels.err.template.missing', { fields: fieldNames(missing) });
      return t('labels.err.template.other');
    }
    if (e.code === 'label_not_printed') return t('labels.err.notPrinted');
    if (e.code === 'label_build_failed') return t('labels.err.build');
  }
  return errorMessage(e);
}
