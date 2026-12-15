import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';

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
  onRefill,
  className,
  id,
  'data-testid': testId,
}: BinCardProps) {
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
            Stock bas
          </Badge>
        )}
      </header>
      <b className="heading">{product}</b>
      <small className="caption">
        Lot {lot} · DDM {dlc} · rempli le {filledAt}
      </small>
      <div
        className="kl-meter"
        role="meter"
        aria-valuenow={remaining}
        aria-valuemin={0}
        aria-valuemax={capacity}
        aria-label="Quantité restante"
      >
        <span style={{ width: pct + '%' }} />
      </div>
      <div className="kl-bin__foot">
        <span className="body-lg">
          {String(remaining).replace('.', ',')} / {capacity} kg
        </span>
        <Button variant="secondary" icon="scan" onClick={onRefill}>
          Remplir
        </Button>
      </div>
    </article>
  );
}
