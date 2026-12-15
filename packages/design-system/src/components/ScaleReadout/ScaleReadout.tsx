import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { Button } from '../Button/Button';
import { eur } from '../eur/eur';
import { Icon } from '../Icon/Icon';

export interface ScaleReadoutProps extends CommonProps {
  product: string;
  /** Weight exactly as read from the scale, already formatted (never rounded here). */
  weight: string;
  tare?: string;
  /** Integer micro-euros. */
  pricePerKg: number;
  /** Integer micro-euros. */
  total: number;
  stable?: boolean;
  onAdd?: () => void;
}

export function ScaleReadout({
  product,
  weight,
  tare,
  pricePerKg,
  total,
  stable = true,
  onAdd,
  className,
  id,
  'data-testid': testId,
}: ScaleReadoutProps) {
  return (
    <section
      className={cx('kl-scale', className)}
      id={id}
      data-testid={testId}
      aria-label="Balance"
    >
      <div className="kl-scale__head">
        <span>
          <Icon name="scale" />
          {product}
        </span>
        <Badge tone={stable ? 'leaf' : 'amber'}>
          {stable ? 'Poids stable' : 'En cours de pesée'}
        </Badge>
      </div>
      <output className="display-xl">
        {weight}
        <small> kg</small>
      </output>
      <dl>
        <div>
          <dt>Tare</dt>
          <dd>{tare ?? '0,000'} kg</dd>
        </div>
        <div>
          <dt>Prix au kilo</dt>
          <dd>{eur(pricePerKg)}</dd>
        </div>
        <div>
          <dt>À payer</dt>
          <dd>{stable ? eur(total) : '—'}</dd>
        </div>
      </dl>
      <Button variant="pay" size="lg" block disabled={!stable} onClick={onAdd}>
        Ajouter au ticket
      </Button>
    </section>
  );
}
