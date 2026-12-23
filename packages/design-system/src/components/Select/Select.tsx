import { useId, type SelectHTMLAttributes } from 'react';
import { Icon } from '../Icon/Icon';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  label: string;
  /** Keeps `label` as the accessible name but hides it visually (inline-edit table cells). */
  hideLabel?: boolean;
  /** Plain strings (value = label) or `{ value, label }` pairs. */
  options: string[] | SelectOption[];
  hint?: string;
  /** Visually hidden help text, read after the label (merged into `aria-describedby`). */
  description?: string;
  /** Matches an option value. */
  value?: string;
}

export function Select({
  label,
  hideLabel,
  options,
  hint,
  description,
  id,
  'aria-describedby': describedBy,
  ...p
}: SelectProps) {
  const auto = useId();
  const i = id || auto;
  const opts: SelectOption[] = (options as (string | SelectOption)[]).map((o) =>
    typeof o === 'string' ? { value: o, label: o } : o,
  );
  const ids = [description ? i + 'd' : '', hint ? i + 'h' : '', describedBy ?? '']
    .filter(Boolean)
    .join(' ');
  return (
    <div className="kl-field">
      <label htmlFor={i} className={hideLabel ? 'kl-sr' : undefined}>
        {label}
      </label>
      <div className="kl-input">
        <select id={i} aria-describedby={ids || undefined} {...p}>
          {opts.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Icon name="chevron-down" />
      </div>
      {description && (
        <p id={i + 'd'} className="kl-sr">
          {description}
        </p>
      )}
      {hint && (
        <p id={i + 'h'} className="kl-field__hint">
          {hint}
        </p>
      )}
    </div>
  );
}
