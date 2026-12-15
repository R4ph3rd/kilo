import { useId, type SelectHTMLAttributes } from 'react';
import { Icon } from '../Icon/Icon';

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  label: string;
  options: string[];
  hint?: string;
  value?: string;
}

export function Select({ label, options, hint, id, ...p }: SelectProps) {
  const auto = useId();
  const i = id || auto;
  return (
    <div className="kl-field">
      <label htmlFor={i}>{label}</label>
      <div className="kl-input">
        <select id={i} {...p}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <Icon name="chevron-down" />
      </div>
      {hint && <p className="kl-field__hint">{hint}</p>}
    </div>
  );
}
