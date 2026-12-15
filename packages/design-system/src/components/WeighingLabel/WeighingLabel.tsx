import { cx, type CommonProps } from '../../internal/cx';
import { Barcode } from '../Barcode/Barcode';
import { eur } from '../eur/eur';

export interface WeighingLabelProps extends CommonProps {
  name: string;
  weight: string;
  pricePerKg: number;
  total: number;
  dlc: string;
  lot: string;
  /** 5-digit item code embedded in the EAN-13 (prefix 21 + item code + total in cents). */
  itemCode: string;
}

export function WeighingLabel({
  name,
  weight,
  pricePerKg,
  total,
  dlc,
  lot,
  itemCode,
  className,
  id,
  'data-testid': testId,
}: WeighingLabelProps) {
  const cents = String(Math.round(total * 100)).padStart(5, '0');
  return (
    <div className={cx('kl-label kl-label--weigh', className)} id={id} data-testid={testId}>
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
          <dt>À payer</dt>
          <dd>{eur(total)}</dd>
        </div>
      </dl>
      <span>
        DLC / DDM {dlc} · Lot {lot}
      </span>
      <Barcode digits={'21' + itemCode + cents} />
    </div>
  );
}
