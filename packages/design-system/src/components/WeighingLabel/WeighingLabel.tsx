import { cx, type CommonProps } from '../../internal/cx';
import { LabelLogo, labelStyle, type LabelTemplateProps } from '../../internal/label';
import { Barcode, ean13 } from '../Barcode/Barcode';
import { eur, MICROS_PER_CENT, microsToCents } from '../eur/eur';

export interface WeighingLabelFields {
  weight?: boolean;
  pricePerKg?: boolean;
  dlc?: boolean;
  lot?: boolean;
  barcode?: boolean;
}

export interface WeighingLabelTexts {
  weight?: string;
  pricePerKg?: string;
  total?: string;
  dlc?: string;
  lot?: string;
}

interface WeighingLabelBaseProps extends CommonProps, LabelTemplateProps {
  name: string;
  weight: string;
  /** Integer micro-euros. */
  pricePerKg: number;
  /** Integer micro-euros; printed and encoded from the same rounded cents. */
  total: number;
  dlc: string;
  lot: string;
  /** Visible fields. Everything shows by default. Name and total always print. */
  fields?: WeighingLabelFields;
  /** Visible text overrides (French defaults). */
  labels?: WeighingLabelTexts;
}

/** One of `itemCode` and `ean13` is required. */
export type WeighingLabelProps = WeighingLabelBaseProps &
  (
    | {
        /** 5-digit item code embedded in the EAN-13 (prefix 21 + item code + total in cents). */
        itemCode: string;
        ean13?: string;
      }
    | {
        itemCode?: string;
        /**
         * Exact 13-digit code to print (valid check digit), as built by core `encodeEmbeddedEan13`.
         * Rendered as is: no code is built, `itemCode` is not checked and no upper price limit
         * applies. Throws a RangeError on a malformed code or a wrong check digit.
         */
        ean13: string;
      }
  );

export function WeighingLabel({
  name,
  weight,
  pricePerKg,
  total,
  dlc,
  lot,
  itemCode,
  ean13: givenEan13,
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
}: WeighingLabelProps) {
  const totalCents = microsToCents(total);
  let code: string;
  if (givenEan13 !== undefined) {
    if (!/^\d{13}$/.test(givenEan13) || ean13(givenEan13.slice(0, 12)).text !== givenEan13) {
      throw new RangeError(`ean13 must be 13 digits with a valid check digit, got "${givenEan13}"`);
    }
    code = givenEan13;
  } else {
    if (itemCode === undefined || !/^\d{5}$/.test(itemCode)) {
      throw new RangeError(`itemCode must be exactly 5 digits, got "${itemCode ?? ''}"`);
    }
    if (totalCents < 0 || totalCents > 99_999) {
      throw new RangeError('total does not fit the 5-digit price field of the EAN-13');
    }
    code = '21' + itemCode + String(totalCents).padStart(5, '0');
  }
  const show = { weight: true, pricePerKg: true, dlc: true, lot: true, barcode: true, ...fields };
  const trace = [
    show.dlc && `${labels?.dlc ?? 'DLC / DDM'} ${dlc}`,
    show.lot && `${labels?.lot ?? 'Lot'} ${lot}`,
  ].filter(Boolean);
  return (
    <div
      className={cx('kl-label kl-label--weigh', className)}
      id={id}
      data-testid={testId}
      style={labelStyle({ widthMm, heightMm, fontScale }, 74)}
    >
      <LabelLogo src={logoSrc} alt={logoAlt} />
      <b className="kl-label__name">{name}</b>
      <dl>
        {show.weight && (
          <div>
            <dt>{labels?.weight ?? 'Poids net'}</dt>
            <dd>{weight} kg</dd>
          </div>
        )}
        {show.pricePerKg && (
          <div>
            <dt>{labels?.pricePerKg ?? 'Prix au kilo'}</dt>
            <dd>{eur(pricePerKg)}</dd>
          </div>
        )}
        <div className="is-total">
          <dt>{labels?.total ?? 'À payer'}</dt>
          <dd>{eur(totalCents * MICROS_PER_CENT)}</dd>
        </div>
      </dl>
      {trace.length > 0 && <span>{trace.join(' · ')}</span>}
      {show.barcode && <Barcode digits={code} />}
    </div>
  );
}
