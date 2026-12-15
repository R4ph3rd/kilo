import type { LabelDocument, LabelField, LabelTemplateConfig } from '@kilo/core';
import {
  Banner,
  RepackLabel,
  ShelfLabel,
  WeighingLabel,
  formatGrams,
  MICROS_PER_CENT,
} from '@kilo/design-system';
import { t } from '../../i18n';
import { frDate } from '../../lib/format';

const MAX_PRICE_CENTS = 99_999;
const PERMILLE = 1000;
/** The in-store EAN-13 holds the item code in its digits 2 to 6 (price layout 2IIIIIPPPPPPC). */
const ITEM_CODE_FROM = 1;
const ITEM_CODE_TO = 6;

/**
 * One label, rendered with the design-system component of its kind. The same view is used by the
 * printer sheet, the template preview and the reprint history, so the three always agree.
 */
export function LabelView({
  template,
  document,
  testId = 'label-preview',
}: {
  template: LabelTemplateConfig;
  document: LabelDocument;
  testId?: string;
}) {
  const has = (f: LabelField) => template.fields.includes(f);
  const common = {
    widthMm: template.paper.widthMm,
    heightMm: template.paper.heightMm,
    fontScale: template.fontScalePermille / PERMILLE,
    ...(template.logo ? { logoSrc: template.logo } : {}),
    'data-testid': testId,
  };
  const date = document.expiry ? frDate(document.expiry.date) : '';
  const weight = formatGrams(document.netGrams ?? 0);
  if (document.kind === 'shelf') {
    return (
      <ShelfLabel
        {...common}
        name={document.name}
        origin={document.origin ?? ''}
        price={document.unitPriceMicros}
        unit={document.unit === 'kg' ? 'kg' : 'pièce'}
        allergens={document.allergens.join(', ')}
        binCode={document.binQr?.replace(/^kilo:bin:/, '')}
        fields={{ origin: has('origin'), allergens: has('allergens'), qr: has('binQr') }}
      />
    );
  }
  if (document.kind === 'repack') {
    return (
      <RepackLabel
        {...common}
        name={document.name}
        weight={weight}
        price={document.priceToPayMicros ?? 0}
        pricePerKg={document.unitPriceMicros}
        dlc={date}
        lot={document.lotNumber ?? ''}
        ingredients={document.ingredients ?? ''}
        allergens={document.allergens.join(', ')}
        fields={{
          weight: has('netWeight'),
          pricePerKg: has('pricePerKg'),
          dlc: has('expiry'),
          lot: has('lot'),
          ingredients: has('ingredients'),
          allergens: has('allergens'),
        }}
      />
    );
  }
  const itemCode = document.ean13?.slice(ITEM_CODE_FROM, ITEM_CODE_TO) ?? '';
  const total = document.priceToPayMicros ?? 0;
  if (!/^\d{5}$/.test(itemCode) || total > MAX_PRICE_CENTS * MICROS_PER_CENT) {
    return <Banner tone="danger" title={t('labels.preview.unavailable')} />;
  }
  return (
    <WeighingLabel
      {...common}
      name={document.name}
      weight={weight}
      pricePerKg={document.unitPriceMicros}
      total={total}
      dlc={date}
      lot={document.lotNumber ?? ''}
      itemCode={itemCode}
      fields={{
        weight: has('netWeight'),
        pricePerKg: has('pricePerKg'),
        dlc: has('expiry'),
        lot: has('lot'),
        barcode: has('ean13'),
      }}
    />
  );
}
