import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';

export interface BinCardLabels {
  lot: string;
  dlc: string;
  filledAt: string;
  lowStock: string;
  remaining: string;
  refill: string;
  unitKg: string;
  unitPiece: string;
}

const DEFAULT_LABELS: BinCardLabels = {
  lot: 'Lot',
  dlc: 'DDM',
  filledAt: 'rempli le',
  lowStock: 'Stock bas',
  remaining: 'Quantité restante',
  refill: 'Remplir',
  unitKg: 'kg',
  unitPiece: 'pièce',
};

export interface BinCardProps extends CommonProps {
  code: string;
  product: string;
  lot: string;
  dlc: string;
  filledAt: string;
  /** Remaining quantity in kg. */
  remaining: number;
  /** Bin capacity in kg. */
  capacity: number;
  /** Unit of `remaining` and `capacity`. Default kg. */
  unit?: 'kg' | 'pièce';
  /** Partial override of the card copy (already translated). */
  labels?: Partial<BinCardLabels>;
  onRefill?: () => void;
}

export function BinCard({
  code,
  product,
  lot,
  dlc,
  filledAt,
  remaining,
  capacity,
  unit = 'kg',
  labels,
  onRefill,
  className,
  id,
  'data-testid': testId,
}: BinCardProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const pct = Math.max(0, Math.min(100, (remaining / capacity) * 100));
  return (
    <article className={cx('kl-card kl-bin', className)} id={id} data-testid={testId}>
      <header>
        <span className="kl-bin__code">
          <Icon name="qr" />
          {code}
        </span>
        {pct < 20 && (
          <Badge tone="amber" icon="alert">
            {l.lowStock}
          </Badge>
        )}
      </header>
      <b className="heading">{product}</b>
      <small className="caption">
        {l.lot} {lot} · {l.dlc} {dlc} · {l.filledAt} {filledAt}
      </small>
      <div
        className="kl-meter"
        role="meter"
        aria-valuenow={remaining}
        aria-valuemin={0}
        aria-valuemax={capacity}
        aria-label={l.remaining}
      >
        <span style={{ width: pct + '%' }} />
      </div>
      <div className="kl-bin__foot">
        <span className="body-lg">
          {String(remaining).replace('.', ',')} / {capacity}{' '}
          {unit === 'kg' ? l.unitKg : l.unitPiece}
        </span>
        <Button variant="secondary" icon="scan" onClick={onRefill}>
          {l.refill}
        </Button>
      </div>
    </article>
  );
}
