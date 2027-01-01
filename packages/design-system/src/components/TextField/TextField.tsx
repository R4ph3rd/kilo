import { useId, type InputHTMLAttributes } from 'react';
import { cx } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  suffix?: string;
  hint?: string;
  error?: string;
  required?: boolean;
}

export function TextField({ label, suffix, hint, error, required, id, ...p }: TextFieldProps) {
  const auto = useId();
  const i = id || auto;
  return (
    <div data-kl="TextField" className={cx('kl-field', error && 'is-error')}>
      <label htmlFor={i}>
        {label}
        {required && <span className="kl-req"> obligatoire</span>}
      </label>
      <div className="kl-input">
        <input id={i} aria-invalid={!!error} aria-describedby={i + 'h'} {...p} />
        {suffix && <span>{suffix}</span>}
      </div>
      {(error || hint) && (
        <p id={i + 'h'} className="kl-field__hint">
          {error && <Icon name="alert" size={16} />}
          {error || hint}
        </p>
      )}
    </div>
  );
}
