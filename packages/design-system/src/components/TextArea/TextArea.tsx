import { useId, useState, type TextareaHTMLAttributes } from 'react';
import { cx } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  /** Visible lines. Default 4. */
  rows?: number;
  /** Counter text when `maxLength` is set. Default « 12 / 500 caractères ». */
  counterLabel?: (count: number, max: number) => string;
}

const defaultCounter = (n: number, max: number) => `${n} / ${max} caractères`;

/** Labelled multi-line field, same states as `TextField`. With `maxLength` it shows a character counter. */
export function TextArea({
  label,
  hint,
  error,
  required,
  rows = 4,
  counterLabel = defaultCounter,
  id,
  value,
  defaultValue,
  onChange,
  maxLength,
  ...p
}: TextAreaProps) {
  const auto = useId();
  const i = id || auto;
  const [inner, setInner] = useState(String(defaultValue ?? ''));
  const text = value !== undefined ? String(value) : inner;
  const described = [error || hint ? i + 'h' : '', maxLength ? i + 'c' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <div data-kl="TextArea" className={cx('kl-field', error && 'is-error')}>
      <label htmlFor={i}>
        {label}
        {required && <span className="kl-req"> obligatoire</span>}
      </label>
      <div className="kl-input kl-input--area">
        <textarea
          id={i}
          rows={rows}
          maxLength={maxLength}
          required={required}
          aria-invalid={!!error}
          aria-describedby={described || undefined}
          value={value}
          defaultValue={value === undefined ? defaultValue : undefined}
          onChange={(e) => {
            setInner(e.target.value);
            onChange?.(e);
          }}
          {...p}
        />
      </div>
      {(error || hint) && (
        <p id={i + 'h'} className="kl-field__hint">
          {error && <Icon name="alert" size={16} />}
          {error || hint}
        </p>
      )}
      {maxLength !== undefined && (
        <p id={i + 'c'} className="kl-field__hint kl-field__count">
          {counterLabel(text.length, maxLength)}
        </p>
      )}
    </div>
  );
}
