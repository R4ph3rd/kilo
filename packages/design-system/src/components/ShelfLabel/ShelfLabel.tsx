import { cx, type CommonProps } from '../../internal/cx';
import { eur } from '../eur/eur';
import { QrCode } from '../QrCode/QrCode';

export interface ShelfLabelProps extends CommonProps {
  name: string;
  origin: string;
  /** Integer micro-euros per unit. */
  price: number;
  unit?: 'kg' | 'pièce';
  allergens: string;
  /** When set, a QR code of the bin code is printed. */
  binCode?: string;
}

export function ShelfLabel({
  name,
  origin,
  price,
  unit = 'kg',
  allergens,
  binCode,
  className,
  id,
  'data-testid': testId,
}: ShelfLabelProps) {
  return (
    <div className={cx('kl-label kl-label--shelf', className)} id={id} data-testid={testId}>
      <div>
        <b className="kl-label__name">{name}</b>
        <span>Origine : {origin}</span>
        <span>Allergènes : {allergens}</span>
      </div>
      {binCode && <QrCode value={binCode} />}
      <output>
        {eur(price)}
        <small> TTC / {unit}</small>
      </output>
    </div>
  );
}
