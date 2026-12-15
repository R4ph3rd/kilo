import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { Button } from '../Button/Button';
import { eur } from '../eur/eur';
import { Icon } from '../Icon/Icon';

export interface PriceReviewCardProps extends CommonProps {
  product: string;
  cause: string;
  costChange: string;
  /** Integer micro-euros. */
  oldPrice: number;
  /** Integer micro-euros. */
  newPrice: number;
  unit?: string;
  onAccept?: () => void;
  onAdjust?: () => void;
  onIgnore?: () => void;
}

export function PriceReviewCard({
  product,
  cause,
  oldPrice,
  newPrice,
  unit = 'kg',
  costChange,
  onAccept,
  onAdjust,
  onIgnore,
  className,
  id,
  'data-testid': testId,
}: PriceReviewCardProps) {
  return (
    <article className={cx('kl-card kl-review', className)} id={id} data-testid={testId}>
      <header>
        <b className="heading">{product}</b>
        <Badge tone="amber">Coût {costChange}</Badge>
      </header>
      <p className="caption">{cause}</p>
      <div className="kl-review__prices">
        <span>
          <small>Actuel</small>
          <s>{eur(oldPrice)}</s>
        </span>
        <Icon name="chevron-right" />
        <span>
          <small>Proposé</small>
          <b className="title">
            {eur(newPrice)}/{unit}
          </b>
        </span>
      </div>
      <footer>
        <Button icon="check" onClick={onAccept}>
          Accepter
        </Button>
        <Button variant="secondary" onClick={onAdjust}>
          Ajuster
        </Button>
        <Button variant="ghost" onClick={onIgnore}>
          Ignorer
        </Button>
      </footer>
    </article>
  );
}
