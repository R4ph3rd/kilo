import {
  Button,
  Inline,
  ReceptionLine,
  Stack,
  type ReceptionLineField,
  type ReceptionLineLabels,
  type ReceptionLineValues,
} from '@kilo/design-system';
import type { ProductKind, SaleUnit } from '@kilo/core';
import { useLayoutEffect, useState } from 'react';
import { t } from '../../i18n';
import { isImpossibleDate, isoFromFr, parsePriceMicros } from '../../lib/format';
import { priceErrorMessage } from './priceError';
import type { LineConfirm, LineInit } from './model';

export type LineMatch = 'alias' | 'gtin' | 'off' | 'new' | 'edit';

export interface LineEditorProps {
  product: string;
  packaging: string;
  match: LineMatch;
  init: LineInit;
  kind: ProductKind;
  saleUnit: SaleUnit;
  /** False while the camera covers the form: nothing takes the focus behind it. */
  focusMissing?: boolean;
  /** Shown for a known code: it points to the wrong product. */
  onWrongProduct?: () => void;
  /** Field errors from the last validation (invariant 9). */
  errors?: { lot?: string; dlc?: string };
  confirmLabel?: string;
  /** The prefilled price comes from the last validated receipt: say so. */
  priceReused?: boolean;
  onConfirm: (values: LineConfirm) => void;
  onCancel?: () => void;
  /** Id of the line card, to tell which editor a scan was typed in. */
  id?: string;
  /** Parcels of the same code scanned while the line is open: each adds one pack. */
  scannedPacks?: number;
  /** Lot or date read by the scanner for this open line. */
  scanFill?: ScanFill;
  /** The confirmation is being written: nothing can be changed, cancelled or confirmed again. */
  busy?: boolean;
  /** What is in the form and whether it differs from what it opened with. */
  onDraft?: (draft: LineDraft) => void;
}

export interface LineDraft {
  values: ReceptionLineValues;
  changed: boolean;
  /** The values the form opened with. */
  opened: ReceptionLineValues;
}

export interface ScanFill {
  seq: number;
  lot?: string;
  dlc?: string;
  dlcKind?: 'DLC' | 'DDM';
}

function labels(): Partial<ReceptionLineLabels> {
  return {
    matchAlias: t('receiving.match.alias'),
    matchGtin: t('receiving.match.gtin'),
    matchOff: t('receiving.match.off'),
    matchNew: t('receiving.match.new'),
    matchEdit: t('receiving.match.edit'),
    packs: t('receiving.line.packs'),
    packsLabel: t('receiving.line.packsLabel'),
    lot: t('receiving.line.lot'),
    dlc: t('receiving.line.dlc'),
    dlcPlaceholder: t('receiving.line.dlcPlaceholder'),
    dlcKind: t('receiving.line.kind'),
    kindDlc: t('receiving.kind.dlc'),
    kindDdm: t('receiving.kind.ddm'),
    origin: t('receiving.line.origin'),
    price: t('receiving.line.price'),
    priceSuffix: t('receiving.line.priceSuffix'),
    quantityWeight: t('receiving.line.quantityWeight'),
    quantityPieces: t('receiving.line.quantityPieces'),
    weightSuffix: t('unit.kg'),
    piecesSuffix: t('unit.piece.other'),
    toEnter: t('receiving.line.toEnter'),
    fromCode: t('receiving.line.fromCode'),
    cancel: t('common.cancel'),
    confirm: t('receiving.line.confirm'),
  };
}

/**
 * Prefilled receiving line: the design-system ReceptionLine, controlled so the app can check the
 * DLC format (JJ/MM/AAAA) before confirming.
 */
export function LineEditor({
  product,
  packaging,
  match,
  init,
  kind,
  saleUnit,
  focusMissing = true,
  onWrongProduct,
  errors = {},
  confirmLabel,
  priceReused,
  onConfirm,
  onCancel,
  id,
  scannedPacks = 0,
  scanFill,
  busy = false,
  onDraft,
}: LineEditorProps) {
  const [values, setValues] = useState<ReceptionLineValues>({
    packs: init.packs,
    lot: init.lot,
    dlc: init.dlc,
    dlcKind: init.kind,
    origin: init.origin,
    price: init.price,
    quantity: init.quantity,
  });
  const [opened] = useState(values);
  useLayoutEffect(() => {
    const changed = (Object.keys(values) as (keyof ReceptionLineValues)[]).some(
      (k) => values[k] !== opened[k],
    );
    onDraft?.({ values, changed, opened });
  });
  const [quantityError, setQuantityError] = useState<string | undefined>();
  const [originError, setOriginError] = useState<string | undefined>();
  // Lot and date block a packaged good (invariant 9), origin blocks fruit and vegetables.
  const required: ReceptionLineField[] = [
    'quantity',
    ...(kind === 'packaged' ? (['lot', 'dlc'] as const) : []),
    ...(kind === 'produce' ? (['origin'] as const) : []),
    'price',
  ];
  const [dlcFormat, setDlcFormat] = useState<string | undefined>();
  const [priceError, setPriceError] = useState<string | undefined>();
  // What the scanner gave this line, applied while rendering. Counted from zero: an editor shown
  // again (after a search) gets back the parcels scanned for it.
  const [countedPacks, setCountedPacks] = useState(0);
  if (scannedPacks > countedPacks) {
    setCountedPacks(scannedPacks);
    setValues((v) => ({ ...v, packs: v.packs + scannedPacks - countedPacks }));
  }
  const [filled, setFilled] = useState(0);
  if (scanFill && scanFill.seq !== filled) {
    setFilled(scanFill.seq);
    const { lot, dlc, dlcKind } = scanFill;
    setValues((v) => ({
      ...v,
      ...(lot !== undefined ? { lot } : {}),
      ...(dlc !== undefined ? { dlc } : {}),
      ...(dlcKind ? { dlcKind } : {}),
    }));
    if (dlc !== undefined) setDlcFormat(undefined);
  }

  const submit = (v: ReceptionLineValues) => {
    const dlcBad = isoFromFr(v.dlc) === null;
    // A price shown and confirmed unchanged keeps its exact value, so no price update is emitted.
    const price =
      v.price === init.price && init.price !== ''
        ? ({ ok: true, micros: init.priceMicros } as const)
        : parsePriceMicros(v.price);
    const dlcMessage = isImpossibleDate(v.dlc) ? 'date.notExisting' : 'receiving.line.dlcFormat';
    setDlcFormat(dlcBad ? t(dlcMessage) : undefined);
    setPriceError(price.ok ? undefined : priceErrorMessage(price.error));
    const origin = v.origin.trim();
    const noOrigin = kind === 'produce' && origin === '';
    setOriginError(noOrigin ? t('receiving.line.originRequired') : undefined);
    setQuantityError(v.quantity ? undefined : t('receiving.line.quantityRequired'));
    if (dlcBad || !price.ok || noOrigin || !v.quantity) return;
    onConfirm({
      priceMicros: price.micros,
      packs: v.packs,
      lot: v.lot.trim(),
      dlc: v.dlc.trim(),
      kind: v.dlcKind,
      origin,
      price: v.price,
      quantity: v.quantity,
    });
  };

  return (
    <Stack gap={2}>
      <ReceptionLine
        data-testid="line-editor"
        id={id}
        product={product}
        packaging={packaging}
        match={match}
        values={values}
        onChange={(v) => {
          setValues(v);
          if (dlcFormat) setDlcFormat(undefined);
          if (priceError) setPriceError(undefined);
          if (quantityError) setQuantityError(undefined);
          if (originError) setOriginError(undefined);
        }}
        quantityKind={saleUnit === 'kg' ? 'weight' : 'pieces'}
        missing={focusMissing ? required : []}
        prefilled={init.prefilled}
        errors={{
          lot: errors.lot,
          dlc: dlcFormat ?? errors.dlc,
          price: priceError,
          quantity: quantityError,
          origin: originError,
        }}
        labels={{
          ...labels(),
          ...(priceReused ? { price: t('receiving.line.priceReused') } : {}),
        }}
        confirmLabel={confirmLabel ?? t('receiving.line.confirm')}
        onConfirm={submit}
        onCancel={onCancel}
        disabled={busy}
      />
      {onWrongProduct && (
        <Inline justify="end">
          <Button variant="secondary" icon="search" disabled={busy} onClick={onWrongProduct}>
            {t('receiving.wrongProduct')}
          </Button>
        </Inline>
      )}
    </Stack>
  );
}
