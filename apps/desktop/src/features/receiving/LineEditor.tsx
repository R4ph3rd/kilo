import {
  Badge,
  Button,
  Grid,
  Inline,
  Panel,
  QuantityStepper,
  SegmentedControl,
  Stack,
  TextField,
  type BadgeProps,
} from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import { isoFromFr } from '../../lib/format';
import type { LineInit, LineValues } from './model';

export type LineMatch = 'alias' | 'gtin' | 'off' | 'new' | 'edit';

const MATCH: Record<LineMatch, [BadgeProps['tone'], string]> = {
  alias: ['leaf', 'receiving.match.alias'],
  gtin: ['info', 'receiving.match.gtin'],
  off: ['lilac', 'receiving.match.off'],
  new: ['amber', 'receiving.match.new'],
  edit: ['neutral', 'receiving.match.edit'],
};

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

/**
 * Prefilled receiving line. Composed from design-system fields because the indexed
 * ReceptionLine is uncontrolled (no way to read the values): see COMPONENT REQUEST in the report.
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
  const [packs, setPacks] = useState(init.packs);
  const [lot, setLot] = useState(init.lot);
  const [dlc, setDlc] = useState(init.dlc);
  const [kind, setKind] = useState<'DLC' | 'DDM'>(init.kind);
  const [origin, setOrigin] = useState(init.origin);
  const [price, setPrice] = useState(init.price);
  const [dlcFormat, setDlcFormat] = useState<string | undefined>();
  const [tone, label] = MATCH[match];
  const hint = (k: 'lot' | 'dlc') =>
    init.prefilled.includes(k) ? t('receiving.line.fromCode') : undefined;

  const submit = () => {
    if (isoFromFr(dlc) === null) {
      setDlcFormat(t('receiving.line.dlcFormat'));
      return;
    }
    setDlcFormat(undefined);
    onConfirm({ packs, lot: lot.trim(), dlc: dlc.trim(), kind, origin: origin.trim(), price });
  };

  return (
    <Panel raised data-testid="line-editor">
      <Stack gap={4}>
        <Inline justify="between" align="center">
          <Stack gap={1}>
            <b className="heading">{product}</b>
            <small className="caption">{packaging}</small>
          </Stack>
          <Badge tone={tone}>{t(label)}</Badge>
        </Inline>
        <Grid min="size-ticket-w" gap={4}>
          <Stack gap={1}>
            <small className="caption">{t('receiving.line.packs')}</small>
            <QuantityStepper
              value={packs}
              min={1}
              label={t('receiving.line.packsLabel')}
              onChange={setPacks}
            />
          </Stack>
          <TextField
            label={t('receiving.line.lot')}
            value={lot}
            onChange={(e) => setLot(e.target.value)}
            hint={hint('lot')}
            error={errors.lot}
          />
          <TextField
            label={t('receiving.line.dlc')}
            placeholder={t('receiving.line.dlcPlaceholder')}
            value={dlc}
            onChange={(e) => setDlc(e.target.value)}
            hint={hint('dlc')}
            error={dlcFormat ?? errors.dlc}
          />
          <TextField
            label={t('receiving.line.origin')}
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
          />
          <TextField
            label={t('receiving.line.price')}
            suffix="€"
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
          <SegmentedControl
            label={t('receiving.line.kind')}
            options={[
              { value: 'DLC', label: t('receiving.kind.dlc') },
              { value: 'DDM', label: t('receiving.kind.ddm') },
            ]}
            value={kind}
            onChange={(v) => setKind(v === 'DDM' ? 'DDM' : 'DLC')}
          />
        </Grid>
        <Inline justify="end">
          {onCancel && (
            <Button variant="ghost" onClick={onCancel}>
              {t('common.cancel')}
            </Button>
          )}
          <Button variant="pay" icon="check" onClick={submit}>
            {confirmLabel ?? t('receiving.line.confirm')}
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}
