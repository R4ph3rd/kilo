import type { InputHTMLAttributes } from 'react';
import { cx } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export interface SearchFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  placeholder?: string;
  value?: string;
  /** Stretch to the width of the container (toolbars next to a title). */
  fullWidth?: boolean;
}

export function SearchField({
  placeholder = 'Rechercher un produit',
  fullWidth,
  ...p
}: SearchFieldProps) {
  return (
    <div className={cx('kl-search', fullWidth && 'kl-search--full')}>
      <Icon name="search" />
      <input type="search" aria-label={placeholder} placeholder={placeholder} {...p} />
    </div>
  );
}
