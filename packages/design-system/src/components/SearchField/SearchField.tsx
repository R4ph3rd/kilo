import type { InputHTMLAttributes } from 'react';
import { Icon } from '../Icon/Icon';

export interface SearchFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  placeholder?: string;
  value?: string;
}

export function SearchField({ placeholder = 'Rechercher un produit', ...p }: SearchFieldProps) {
  return (
    <div className="kl-search">
      <Icon name="search" />
      <input type="search" aria-label={placeholder} placeholder={placeholder} {...p} />
    </div>
  );
}
