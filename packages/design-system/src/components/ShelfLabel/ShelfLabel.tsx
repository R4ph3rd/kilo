import { cx, type CommonProps } from '../../internal/cx';
import { LabelLogo, labelStyle, type LabelTemplateProps } from '../../internal/label';
import { eur } from '../eur/eur';
import { QrCode } from '../QrCode/QrCode';

export interface ShelfLabelFields {
  origin?: boolean;
  allergens?: boolean;
  /** Bin QR code (still needs `binCode`). */
  qr?: boolean;
}

export interface ShelfLabelTexts {
  origin?: string;
  allergens?: string;
  /** Unit shown after the price, default « TTC / kg » built from `unit`. */
  vatSuffix?: string;
}

export interface ShelfLabelProps extends CommonProps, LabelTemplateProps {
  name: string;
  origin: string;
  /** Integer micro-euros per unit. */
  price: number;
  unit?: 'kg' | 'pièce';
  allergens: string;
  /** When set, a QR code of this text is printed (what the scanner reads). */
  binCode?: string;
  /** Readable bin code printed under the QR. Default: `binCode`. */
  binText?: string;
  /** Visible fields. Everything shows by default. Price and name always print (legal). */
  fields?: ShelfLabelFields;
  /** Visible text overrides (French defaults). */
  labels?: ShelfLabelTexts;
}

export function ShelfLabel({
  name,
  origin,
  price,
  unit = 'kg',
  allergens,
  binCode,
  binText,
  fields,
  labels,
  widthMm,
  heightMm,
  fontScale,
  logoSrc,
  logoAlt,
  className,
  id,
  'data-testid': testId,
}: ShelfLabelProps) {
  const show = { origin: true, allergens: true, qr: true, ...fields };
  return (
    <div
      className={cx('kl-label kl-label--shelf', className)}
      id={id}
      data-testid={testId}
      style={labelStyle({ widthMm, heightMm, fontScale }, 95)}
    >
      <div>
        <LabelLogo src={logoSrc} alt={logoAlt} />
        <b className="kl-label__name">{name}</b>
        {show.origin && (
          <span>
            {labels?.origin ?? 'Origine :'} {origin}
          </span>
        )}
        {show.allergens && (
          <span>
            {labels?.allergens ?? 'Allergènes :'} {allergens}
          </span>
        )}
      </div>
      {binCode && show.qr && (
        <div className="kl-label__bin">
          <QrCode value={binCode} label={`QR ${binText ?? binCode}`} />
          <span>{binText ?? binCode}</span>
        </div>
      )}
      <output>
        {eur(price)}
        <small> {labels?.vatSuffix ?? `TTC / ${unit}`}</small>
      </output>
    </div>
  );
}
