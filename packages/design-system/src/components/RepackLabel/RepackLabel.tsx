import { cx, type CommonProps } from '../../internal/cx';
import { LabelLogo, labelStyle, type LabelTemplateProps } from '../../internal/label';
import { eur } from '../eur/eur';

export interface RepackLabelFields {
  weight?: boolean;
  pricePerKg?: boolean;
  dlc?: boolean;
  lot?: boolean;
  ingredients?: boolean;
  allergens?: boolean;
}

export interface RepackLabelTexts {
  weight?: string;
  pricePerKg?: string;
  price?: string;
  ingredients?: string;
  allergens?: string;
  dlc?: string;
  lot?: string;
}

export interface RepackLabelProps extends CommonProps, LabelTemplateProps {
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
  /** Visible fields. Everything shows by default. Name and price always print. */
  fields?: RepackLabelFields;
  /** Visible text overrides (French defaults). */
  labels?: RepackLabelTexts;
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
}: RepackLabelProps) {
  const show = {
    weight: true,
    pricePerKg: true,
    dlc: true,
    lot: true,
    ingredients: true,
    allergens: true,
    ...fields,
  };
  const trace = [
    show.dlc && `${labels?.dlc ?? 'DLC / DDM'} ${dlc}`,
    show.lot && `${labels?.lot ?? 'Lot'} ${lot}`,
  ].filter(Boolean);
  return (
    <div
      className={cx('kl-label kl-label--repack', className)}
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
          <dt>{labels?.price ?? 'Prix'}</dt>
          <dd>{eur(price)}</dd>
        </div>
      </dl>
      {show.ingredients && (
        <span>
          {labels?.ingredients ?? 'Ingrédients :'} {ingredients}
        </span>
      )}
      {show.allergens && (
        <span>
          {labels?.allergens ?? 'Allergènes :'} <strong>{allergens}</strong>
        </span>
      )}
      {trace.length > 0 && <span>{trace.join(' · ')}</span>}
    </div>
  );
}
