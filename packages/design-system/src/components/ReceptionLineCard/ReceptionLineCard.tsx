import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { Button } from '../Button/Button';
import { eurPrecise } from '../eur/eur';
import { Icon } from '../Icon/Icon';
import { KeyValueList } from '../KeyValueList/KeyValueList';

export interface ReceptionLineCardLabels {
  packs: string;
  quantity: string;
  lot: string;
  dlc: string;
  ddm: string;
  origin: string;
  price: string;
  missing: string;
  edit: string;
  remove: string;
}

const DEFAULT_LABELS: ReceptionLineCardLabels = {
  packs: 'Colis',
  quantity: 'Quantité',
  lot: 'N° de lot',
  dlc: 'DLC',
  ddm: 'DDM',
  origin: 'Origine',
  price: 'Prix du colis HT',
  missing: 'Non renseigné',
  edit: 'Modifier',
  remove: 'Supprimer',
};

export interface ReceptionLineCardProps extends CommonProps {
  product: string;
  packaging?: string;
  packs: number;
  /** Total quantity, already formatted (« 20 kg »). Row hidden when omitted. */
  quantity?: string;
  lot?: string;
  /** Date already formatted JJ/MM/AAAA. */
  dlc?: string;
  dlcKind?: 'DLC' | 'DDM';
  /** Row hidden when omitted. */
  origin?: string;
  /** Integer micro-euros. */
  priceMicros?: number;
  /** Destination bin code, shown as a badge. */
  bin?: string;
  /** Blocking problems of the line, already translated. */
  errors?: string[];
  /** Edit action; no button when omitted. */
  onEdit?: () => void;
  /** Removal action, apart from edit; no button when omitted. The app confirms or offers undo. */
  onRemove?: () => void;
  /** Short remark on the line, already translated (« Prix de la dernière réception »). */
  note?: string;
  disabled?: boolean;
  labels?: Partial<ReceptionLineCardLabels>;
}

/** Read-only received line as a card, the narrow screen form of a receiving table row. */
export function ReceptionLineCard({
  product,
  packaging,
  packs,
  quantity,
  lot,
  dlc,
  dlcKind = 'DLC',
  origin,
  priceMicros,
  bin,
  errors = [],
  onEdit,
  onRemove,
  note,
  disabled,
  labels,
  className,
  id,
  'data-testid': testId,
}: ReceptionLineCardProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const item = (key: string, label: string, value: string) => ({ key, label, value });
  return (
    <article className={cx('kl-card kl-rcard', className)} id={id} data-testid={testId}>
      <header>
        <div>
          <b className="heading">{product}</b>
          {packaging && <small className="caption">{packaging}</small>}
        </div>
        {bin && <Badge tone="lilac">{bin}</Badge>}
      </header>
      <KeyValueList
        density="compact"
        items={[
          item('packs', l.packs, String(packs)),
          ...(quantity ? [item('quantity', l.quantity, quantity)] : []),
          item('lot', l.lot, lot || l.missing),
          item('dlc', dlcKind === 'DDM' ? l.ddm : l.dlc, dlc || l.missing),
          ...(origin !== undefined ? [item('origin', l.origin, origin || l.missing)] : []),
          item('price', l.price, priceMicros === undefined ? l.missing : eurPrecise(priceMicros)),
        ]}
      />
      {note && (
        <p className="kl-rcard__note">
          <Icon name="info" size={16} />
          {note}
        </p>
      )}
      {errors.length > 0 && (
        <ul className="kl-rcard__errors">
          {errors.map((e) => (
            <li key={e}>
              <Icon name="alert" size={16} />
              {e}
            </li>
          ))}
        </ul>
      )}
      {(onEdit || onRemove) && (
        <footer className="kl-rcard__actions">
          {onRemove && (
            <Button
              variant="ghost"
              aria-label={`${l.remove} : ${product}`}
              disabled={disabled}
              onClick={onRemove}
            >
              {l.remove}
            </Button>
          )}
          {onEdit && (
            <Button
              variant="secondary"
              icon="edit"
              aria-label={`${l.edit} : ${product}`}
              disabled={disabled}
              onClick={onEdit}
            >
              {l.edit}
            </Button>
          )}
        </footer>
      )}
    </article>
  );
}
