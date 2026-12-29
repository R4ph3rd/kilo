import { useEffect, useRef, useState } from 'react';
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
  /** Per pack: integer grams (`quantityKind="weight"`) or integer pieces. Undefined when empty. */
  quantity?: number;
}

export type ReceptionQuantityKind = 'weight' | 'pieces';

/** Fields the app can mark as still to enter, in the order they appear. */
export type ReceptionLineField = 'quantity' | 'lot' | 'dlc' | 'origin' | 'price';

const FIELD_ORDER: ReceptionLineField[] = ['quantity', 'lot', 'dlc', 'origin', 'price'];

/** Exact text to integer conversion (no float): « 12,5 » kg is 12500 g. Empty or zero: undefined. */
function parseQuantity(text: string, kind: ReceptionQuantityKind): number | undefined {
  const [whole = '', decimals = ''] = text.split(/[.,]/);
  const n =
    kind === 'weight'
      ? Number(whole || '0') * 1000 + Number(decimals.padEnd(3, '0'))
      : Number(whole);
  return n > 0 ? n : undefined;
}

function formatQuantity(value: number | undefined, kind: ReceptionQuantityKind): string {
  if (value === undefined) return '';
  if (kind === 'pieces') return String(value);
  const grams = value % 1000;
  const decimals = String(grams).padStart(3, '0').replace(/0+$/, '');
  const kilos = String((value - grams) / 1000);
  return decimals ? `${kilos},${decimals}` : kilos;
}

/** What may be typed: 6 digits, plus 3 decimals for kilograms. */
const TYPABLE: Record<ReceptionQuantityKind, RegExp> = {
  weight: /^\d{0,6}([.,]\d{0,3})?$/,
  pieces: /^\d{0,6}$/,
};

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
  quantityWeight: string;
  quantityPieces: string;
  weightSuffix: string;
  piecesSuffix: string;
  /** Shown under each field listed in `missing`. */
  toEnter: string;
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
  quantityWeight: 'Poids par colis',
  quantityPieces: 'Pièces par colis',
  weightSuffix: 'kg',
  piecesSuffix: 'pièces',
  toEnter: 'À saisir',
  fromCode: 'Lu dans le code',
  cancel: 'Annuler',
  confirm: 'Confirmer la ligne',
};

export interface ReceptionLineErrors {
  packs?: string;
  quantity?: string;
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
  /** Integer grams or pieces per pack. */
  quantity?: number;
  /** Shows the quantity per pack field (weight in kg, or pieces). No field when omitted. */
  quantityKind?: ReceptionQuantityKind;
  /**
   * Fields still to enter: marked « À saisir » while empty; the first one takes the focus once
   * per product and packaging.
   */
  missing?: ReceptionLineField[];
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
  quantity,
  quantityKind,
  missing = [],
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
    quantity,
  });
  const cur = values ?? inner;
  const set = (patch: Partial<ReceptionLineValues>) => {
    const next = { ...cur, ...patch };
    setInner(next);
    onChange?.(next);
  };
  const tag = (k: 'lot' | 'dlc') => (prefilled.includes(k) ? l.fromCode : undefined);
  const [quantityText, setQuantityText] = useState(() =>
    quantityKind ? formatQuantity(cur.quantity, quantityKind) : '',
  );
  // The typed text is kept (« 12, ») as long as it still means the current value.
  const shownQuantity = !quantityKind
    ? ''
    : parseQuantity(quantityText, quantityKind) === cur.quantity
      ? quantityText
      : formatQuantity(cur.quantity, quantityKind);

  const empty: Record<ReceptionLineField, boolean> = {
    quantity: quantityKind !== undefined && cur.quantity === undefined,
    lot: !cur.lot.trim(),
    dlc: !cur.dlc.trim(),
    origin: !cur.origin.trim(),
    price: !cur.price.trim(),
  };
  const toEnter = FIELD_ORDER.filter((f) => missing.includes(f) && empty[f]);
  const mark = (f: ReceptionLineField) =>
    toEnter.includes(f) && !errors[f]
      ? { 'data-missing': true, 'aria-required': true as const }
      : {};
  const hint = (f: ReceptionLineField, other?: string) => (toEnter.includes(f) ? l.toEnter : other);

  const root = useRef<HTMLElement>(null);
  const focused = useRef<string>();
  const first = toEnter[0];
  useEffect(() => {
    const line = `${product}\n${packaging}`;
    if (!first || disabled || focused.current === line) return;
    focused.current = line;
    root.current?.querySelector<HTMLInputElement>(`input[data-field="${first}"]`)?.focus();
  }, [product, packaging, first, disabled]);

  const tones: Record<ReceptionMatch, [Tone, string]> = {
    alias: ['leaf', l.matchAlias],
    gtin: ['info', l.matchGtin],
    off: ['lilac', l.matchOff],
    new: ['amber', l.matchNew],
    edit: ['neutral', l.matchEdit],
  };
  const [tone, text] = tones[match];
  return (
    <article
      ref={root}
      className={cx('kl-card kl-recline', className)}
      id={id}
      data-testid={testId}
    >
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
        {quantityKind && (
          <TextField
            label={quantityKind === 'weight' ? l.quantityWeight : l.quantityPieces}
            suffix={quantityKind === 'weight' ? l.weightSuffix : l.piecesSuffix}
            inputMode={quantityKind === 'weight' ? 'decimal' : 'numeric'}
            value={shownQuantity}
            onChange={(e) => {
              const text = e.target.value;
              if (!TYPABLE[quantityKind].test(text)) return;
              setQuantityText(text);
              set({ quantity: parseQuantity(text, quantityKind) });
            }}
            data-field="quantity"
            {...mark('quantity')}
            hint={hint('quantity')}
            error={errors.quantity}
            disabled={disabled}
          />
        )}
        <TextField
          label={l.lot}
          value={cur.lot}
          onChange={(e) => set({ lot: e.target.value })}
          data-field="lot"
          {...mark('lot')}
          hint={hint('lot', tag('lot'))}
          error={errors.lot}
          disabled={disabled}
        />
        <TextField
          label={l.dlc}
          value={cur.dlc}
          onChange={(e) => set({ dlc: e.target.value })}
          placeholder={l.dlcPlaceholder}
          data-field="dlc"
          {...mark('dlc')}
          hint={hint('dlc', tag('dlc'))}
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
          data-field="origin"
          {...mark('origin')}
          hint={hint('origin')}
          error={errors.origin}
          disabled={disabled}
        />
        <TextField
          label={l.price}
          suffix={l.priceSuffix}
          inputMode="decimal"
          value={cur.price}
          onChange={(e) => set({ price: e.target.value })}
          data-field="price"
          {...mark('price')}
          hint={hint('price')}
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
