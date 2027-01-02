import {
  stripBinQrPrefix,
  type LabelDocument,
  type LabelField,
  type LabelTemplateConfig,
} from '@kilo/core';
import { Banner, RepackLabel, ShelfLabel, WeighingLabel, formatGrams } from '@kilo/design-system';
import { t } from '../../i18n';
import { frDate } from '../../lib/format';

const PERMILLE = 1000;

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
        labels={{
          vatSuffix: t('labels.vatSuffix', {
            unit: document.unit === 'kg' ? 'kg' : t('labels.unit.piece'),
          }),
        }}
        allergens={document.allergens.join(', ')}
        binCode={document.binQr ?? undefined}
        binText={document.binQr ? (stripBinQrPrefix(document.binQr) ?? document.binQr) : undefined}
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
  // A weighed document always carries its exact EAN-13 from core; it is printed unchanged.
  if (!document.ean13) return <Banner tone="danger" title={t('labels.preview.unavailable')} />;
  return (
    <WeighingLabel
      {...common}
      name={document.name}
      weight={weight}
      pricePerKg={document.unitPriceMicros}
      total={document.priceToPayMicros ?? 0}
      dlc={date}
      lot={document.lotNumber ?? ''}
      ean13={document.ean13}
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
