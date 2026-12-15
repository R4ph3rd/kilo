import { cx, type CommonProps } from '../../internal/cx';
import { eur } from '../eur/eur';

export interface RepackLabelProps extends CommonProps {
  name: string;
  weight: string;
  /** Integer micro-euros. */
  price: number;
  /** Integer micro-euros. */
  pricePerKg: number;
  dlc: string;
  lot: string;
  ingredients: string;
  allergens: string;
}

export function RepackLabel({
  name,
  weight,
  price,
  pricePerKg,
  dlc,
  lot,
  ingredients,
  allergens,
  className,
  id,
  'data-testid': testId,
}: RepackLabelProps) {
  return (
    <div className={cx('kl-label kl-label--repack', className)} id={id} data-testid={testId}>
      <b className="kl-label__name">{name}</b>
      <dl>
        <div>
          <dt>Poids net</dt>
          <dd>{weight} kg</dd>
        </div>
        <div>
          <dt>Prix au kilo</dt>
          <dd>{eur(pricePerKg)}</dd>
        </div>
        <div className="is-total">
          <dt>Prix</dt>
          <dd>{eur(price)}</dd>
        </div>
      </dl>
      <span>Ingrédients : {ingredients}</span>
      <span>
        Allergènes : <strong>{allergens}</strong>
      </span>
      <span>
        DLC / DDM {dlc} · Lot {lot}
      </span>
    </div>
  );
}
