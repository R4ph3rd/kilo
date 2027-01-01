import { cx, type CommonProps } from '../../internal/cx';
import { TextField } from '../TextField/TextField';

export interface CheckoutContactValues {
  name: string;
  phone: string;
  email: string;
}

export interface CheckoutContactLabels {
  legend: string;
  name: string;
  phone: string;
  phoneHint: string;
  email: string;
}

const DEFAULT_LABELS: CheckoutContactLabels = {
  legend: 'Vos coordonnées',
  name: 'Nom',
  phone: 'Téléphone',
  phoneHint: 'Pour vous prévenir en cas de question sur la commande.',
  email: 'E-mail (facultatif)',
};

export interface CheckoutContactProps extends CommonProps {
  values: CheckoutContactValues;
  onChange: (values: CheckoutContactValues) => void;
  errors?: Partial<Record<keyof CheckoutContactValues, string>>;
  disabled?: boolean;
  /** false = no e-mail field; `values.email` is ignored. Default true. */
  showEmail?: boolean;
  labels?: Partial<CheckoutContactLabels>;
}

/** Contact block of the checkout: name and phone (required), optional e-mail (`showEmail`). */
export function CheckoutContact({
  values,
  onChange,
  errors,
  disabled,
  showEmail = true,
  labels,
  className,
  id,
  'data-testid': testId,
}: CheckoutContactProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const set = (key: keyof CheckoutContactValues) => (e: { target: { value: string } }) =>
    onChange({ ...values, [key]: e.target.value });
  return (
    <fieldset
      data-kl="CheckoutContact"
      className={cx('kl-fieldset', className)}
      id={id}
      data-testid={testId}
      disabled={disabled}
    >
      <legend className="heading">{l.legend}</legend>
      <TextField
        label={l.name}
        name="name"
        autoComplete="name"
        aria-required="true"
        value={values.name}
        onChange={set('name')}
        error={errors?.name}
      />
      <TextField
        label={l.phone}
        name="tel"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        aria-required="true"
        value={values.phone}
        onChange={set('phone')}
        hint={l.phoneHint}
        error={errors?.phone}
      />
      {showEmail && (
        <TextField
          label={l.email}
          name="email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={set('email')}
          error={errors?.email}
        />
      )}
    </fieldset>
  );
}
