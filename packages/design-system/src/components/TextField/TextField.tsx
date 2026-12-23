import { useId, type InputHTMLAttributes } from 'react';
import { cx } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  /** Keeps `label` as the accessible name but hides it visually (inline-edit table cells). */
  hideLabel?: boolean;
  suffix?: string;
  hint?: string;
  /** Visually hidden help text, read after the label (merged into `aria-describedby`). */
  description?: string;
  error?: string;
  required?: boolean;
}

export function TextField({
  label,
  hideLabel,
  suffix,
  hint,
  description,
  error,
  required,
  id,
  'aria-describedby': describedBy,
  ...p
}: TextFieldProps) {
  const auto = useId();
  const i = id || auto;
  const ids = [description ? i + 'd' : '', error || hint ? i + 'h' : '', describedBy ?? '']
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cx('kl-field', error && 'is-error')}>
      <label htmlFor={i} className={hideLabel ? 'kl-sr' : undefined}>
        {label}
        {required && <span className="kl-req"> obligatoire</span>}
      </label>
      <div className="kl-input">
        <input id={i} aria-invalid={!!error} aria-describedby={ids || undefined} {...p} />
        {suffix && <span>{suffix}</span>}
      </div>
      {description && (
        <p id={i + 'd'} className="kl-sr">
          {description}
        </p>
      )}
      {(error || hint) && (
        <p id={i + 'h'} className="kl-field__hint">
          {error && <Icon name="alert" size={16} />}
          {error || hint}
        </p>
      )}
    </div>
  );
}
