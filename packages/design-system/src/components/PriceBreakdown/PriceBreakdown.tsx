import { cx, type CommonProps } from '../../internal/cx';
import { Banner } from '../Banner/Banner';
import { eur } from '../eur/eur';

export interface PriceBreakdownProps extends CommonProps {
  rows: [string, string][];
  /** Rounded price, integer micro-euros. */
  rounded: number;
  unit?: string;
  realMargin: string;
  targetMargin: string;
  /** Minimum allowed price; a rounded price below it is refused. */
  floorPrice?: number; // integer micro-euros
}

export function PriceBreakdown({
  rows,
  rounded,
  unit = 'kg',
  realMargin,
  targetMargin,
  floorPrice,
  className,
  id,
  'data-testid': testId,
}: PriceBreakdownProps) {
  const refused = floorPrice != null && rounded < floorPrice;
  return (
    <section
      data-kl="PriceBreakdown"
      className={cx('kl-card', className)}
      id={id}
      data-testid={testId}
    >
      <h3 className="heading">Calcul du prix</h3>
      <dl className="kl-kv">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="kl-price__result">
        <span>Prix arrondi TTC</span>
        <output className="display-lg">
          {eur(rounded)}
          <small>/{unit}</small>
        </output>
      </div>
      {refused ? (
        <Banner tone="danger" title="Prix sous la marge plancher">
          Prix minimal : {eur(floorPrice ?? 0)}/{unit}
        </Banner>
      ) : (
        <Banner tone="success" title={`Marque réelle ${realMargin}`}>
          Cible {targetMargin}
        </Banner>
      )}
    </section>
  );
}
