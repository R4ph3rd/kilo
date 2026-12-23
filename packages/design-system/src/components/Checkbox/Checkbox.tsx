import type { InputHTMLAttributes } from 'react';
import { Icon } from '../Icon/Icon';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  /** Show only the box; `label` stays the accessible name (for a column of boxes in a table or grid). */
  hideLabel?: boolean;
}

export function Checkbox({ label, hideLabel, ...p }: CheckboxProps) {
  return (
    <label className="kl-check">
      <input type="checkbox" aria-label={hideLabel ? label : undefined} {...p} />
      <span className="kl-check__box">
        <Icon name="check" size={18} />
      </span>
      {!hideLabel && label}
    </label>
  );
}
