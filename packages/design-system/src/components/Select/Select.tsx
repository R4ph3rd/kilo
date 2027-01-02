import { useId, type SelectHTMLAttributes } from 'react';
import { Icon } from '../Icon/Icon';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  label: string;
  /** Plain strings (value = label) or `{ value, label }` pairs. */
  options: string[] | SelectOption[];
  hint?: string;
  /** Matches an option value. */
  value?: string;
}

export function Select({ label, options, hint, id, ...p }: SelectProps) {
  const auto = useId();
  const i = id || auto;
  const opts: SelectOption[] = (options as (string | SelectOption)[]).map((o) =>
    typeof o === 'string' ? { value: o, label: o } : o,
  );
  return (
    <div data-kl="Select" className="kl-field">
      <label htmlFor={i}>{label}</label>
      <div className="kl-input">
        <select id={i} {...p}>
          {opts.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Icon name="chevron-down" />
      </div>
      {hint && <p className="kl-field__hint">{hint}</p>}
    </div>
  );
}
