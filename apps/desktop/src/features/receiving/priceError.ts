import { t } from '../../i18n';
import type { PriceError } from '../../lib/format';

export function priceErrorMessage(e: PriceError): string {
  switch (e) {
    case 'empty':
      return t('receiving.err.price_empty');
    case 'negative':
      return t('receiving.err.price_negative');
    case 'decimals':
      return t('receiving.err.price_decimals');
    default:
      return t('receiving.err.price_invalid');
  }
}
