import {
  ReceptionLine,
  type ReceptionLineLabels,
  type ReceptionLineValues,
} from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import { isoFromFr } from '../../lib/format';
import type { LineInit, LineValues } from './model';

export type LineMatch = 'alias' | 'gtin' | 'off' | 'new' | 'edit';

export interface LineEditorProps {
  product: string;
  packaging: string;
  match: LineMatch;
  init: LineInit;
  /** Field errors from the last validation (invariant 9). */
  errors?: { lot?: string; dlc?: string };
  confirmLabel?: string;
  onConfirm: (values: LineValues) => void;
  onCancel?: () => void;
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
  errors = {},
  confirmLabel,
  onConfirm,
  onCancel,
}: LineEditorProps) {
  const [values, setValues] = useState<ReceptionLineValues>({
    packs: init.packs,
    lot: init.lot,
    dlc: init.dlc,
    dlcKind: init.kind,
    origin: init.origin,
    price: init.price,
  });
  const [dlcFormat, setDlcFormat] = useState<string | undefined>();

  const submit = (v: ReceptionLineValues) => {
    if (isoFromFr(v.dlc) === null) {
      setDlcFormat(t('receiving.line.dlcFormat'));
      return;
    }
    setDlcFormat(undefined);
    onConfirm({
      packs: v.packs,
      lot: v.lot.trim(),
      dlc: v.dlc.trim(),
      kind: v.dlcKind,
      origin: v.origin.trim(),
      price: v.price,
    });
  };

  return (
    <ReceptionLine
      data-testid="line-editor"
      product={product}
      packaging={packaging}
      match={match}
      values={values}
      onChange={(v) => {
        setValues(v);
        if (dlcFormat) setDlcFormat(undefined);
      }}
      prefilled={init.prefilled}
      errors={{ lot: errors.lot, dlc: dlcFormat ?? errors.dlc }}
      labels={labels()}
      confirmLabel={confirmLabel ?? t('receiving.line.confirm')}
      onConfirm={submit}
      onCancel={onCancel}
    />
  );
}
