import { useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Badge, type Tone } from '../Badge/Badge';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';
import { QuantityStepper } from '../QuantityStepper/QuantityStepper';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';
import { TextField } from '../TextField/TextField';

export type ReceptionMatch = 'alias' | 'gtin' | 'off' | 'new' | 'edit';

export interface ReceptionLineValues {
  packs: number;
  lot: string;
  dlc: string;
  dlcKind: 'DLC' | 'DDM';
  origin: string;
  price: string;
}

export interface ReceptionLineLabels {
  matchAlias: string;
  matchGtin: string;
  matchOff: string;
  matchNew: string;
  matchEdit: string;
  packs: string;
  packsLabel: string;
  lot: string;
  dlc: string;
  dlcPlaceholder: string;
  dlcKind: string;
  kindDlc: string;
  kindDdm: string;
  origin: string;
  price: string;
  priceSuffix: string;
  fromCode: string;
  cancel: string;
  confirm: string;
}

const DEFAULT_LABELS: ReceptionLineLabels = {
  matchAlias: 'Code connu',
  matchGtin: 'Nouveau fournisseur',
  matchOff: 'Open Food Facts',
  matchNew: 'À créer',
  matchEdit: 'Modification',
  packs: 'Colis',
  packsLabel: 'Nombre de colis',
  lot: 'N° de lot',
  dlc: 'DLC / DDM',
  dlcPlaceholder: 'JJ/MM/AAAA',
  dlcKind: 'Type de date',
  kindDlc: 'DLC',
  kindDdm: 'DDM',
  origin: 'Origine',
  price: 'Prix du colis HT',
  priceSuffix: '€',
  fromCode: 'Lu dans le code',
  cancel: 'Annuler',
  confirm: 'Confirmer la ligne',
};

export interface ReceptionLineErrors {
  packs?: string;
  lot?: string;
  dlc?: string;
  origin?: string;
  price?: string;
}

export interface ReceptionLineProps extends CommonProps {
  product: string;
  packaging: string;
  match?: ReceptionMatch;
  /** Initial values when uncontrolled. */
  packs?: number;
  lot?: string;
  dlc?: string;
  origin?: string;
  price?: string;
  /** Controlled values. When set, the component follows them and reports edits through `onChange`. */
  values?: ReceptionLineValues;
  onChange?: (values: ReceptionLineValues) => void;
  prefilled?: ('lot' | 'dlc')[];
  errors?: ReceptionLineErrors;
  /** Partial override of every visible string (already translated). */
  labels?: Partial<ReceptionLineLabels>;
  /** Overrides the confirm button text (wins over `labels.confirm`). */
  confirmLabel?: string;
  disabled?: boolean;
  onConfirm?: (values: ReceptionLineValues) => void;
  onCancel?: () => void;
}

export function ReceptionLine({
  product,
  packaging,
  match = 'alias',
  packs = 1,
  lot = '',
  dlc = '',
  origin = '',
  price = '',
  values,
  onChange,
  prefilled = [],
  errors = {},
  labels,
  confirmLabel,
  disabled,
  onConfirm,
  onCancel,
  className,
  id,
  'data-testid': testId,
}: ReceptionLineProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const [inner, setInner] = useState<ReceptionLineValues>({
    packs,
    lot,
    dlc,
    dlcKind: 'DLC',
    origin,
    price,
  });
  const cur = values ?? inner;
  const set = (patch: Partial<ReceptionLineValues>) => {
    const next = { ...cur, ...patch };
    setInner(next);
    onChange?.(next);
  };
  const tag = (k: 'lot' | 'dlc') => (prefilled.includes(k) ? l.fromCode : undefined);
  const tones: Record<ReceptionMatch, [Tone, string]> = {
    alias: ['leaf', l.matchAlias],
    gtin: ['info', l.matchGtin],
    off: ['lilac', l.matchOff],
    new: ['amber', l.matchNew],
    edit: ['neutral', l.matchEdit],
  };
  const [tone, text] = tones[match];
  return (
    <article className={cx('kl-card kl-recline', className)} id={id} data-testid={testId}>
      <header>
        <div>
          <b className="heading">{product}</b>
          <small className="caption">{packaging}</small>
        </div>
        <Badge tone={tone}>{text}</Badge>
      </header>
      <div className="kl-recline__grid">
        <div className={cx('kl-field', errors.packs && 'is-error')}>
          <span className="kl-field__label">{l.packs}</span>
          <QuantityStepper
            value={cur.packs}
            min={1}
            label={l.packsLabel}
            onChange={(n) => !disabled && set({ packs: n })}
          />
          {errors.packs && (
            <p className="kl-field__hint">
              <Icon name="alert" size={16} />
              {errors.packs}
            </p>
          )}
        </div>
        <TextField
          label={l.lot}
          value={cur.lot}
          onChange={(e) => set({ lot: e.target.value })}
          hint={tag('lot')}
          error={errors.lot}
          disabled={disabled}
        />
        <TextField
          label={l.dlc}
          value={cur.dlc}
          onChange={(e) => set({ dlc: e.target.value })}
          placeholder={l.dlcPlaceholder}
          hint={tag('dlc')}
          error={errors.dlc}
          disabled={disabled}
        />
        <SegmentedControl
          label={l.dlcKind}
          options={[
            { value: 'DLC', label: l.kindDlc },
            { value: 'DDM', label: l.kindDdm },
          ]}
          value={cur.dlcKind}
          onChange={(v) => !disabled && set({ dlcKind: v === 'DDM' ? 'DDM' : 'DLC' })}
        />
        <TextField
          label={l.origin}
          value={cur.origin}
          onChange={(e) => set({ origin: e.target.value })}
          error={errors.origin}
          disabled={disabled}
        />
        <TextField
          label={l.price}
          suffix={l.priceSuffix}
          inputMode="decimal"
          value={cur.price}
          onChange={(e) => set({ price: e.target.value })}
          error={errors.price}
          disabled={disabled}
        />
      </div>
      <footer>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={disabled}>
            {l.cancel}
          </Button>
        )}
        <Button variant="pay" icon="check" onClick={() => onConfirm?.(cur)} disabled={disabled}>
          {confirmLabel ?? l.confirm}
        </Button>
      </footer>
    </article>
  );
}
