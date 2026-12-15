import type { InputHTMLAttributes } from 'react';
import { Icon } from '../Icon/Icon';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
}

export function Checkbox({ label, ...p }: CheckboxProps) {
  return (
    <label className="kl-check">
      <input type="checkbox" {...p} />
      <span className="kl-check__box">
        <Icon name="check" size={18} />
      </span>
      {label}
    </label>
  );
}
