import type { ButtonHTMLAttributes } from 'react';
import { cx } from '../../internal/cx';
import { Icon, type IconName } from '../Icon/Icon';

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'aria-label'
> {
  icon: IconName;
  /** Required accessible name (also used as tooltip). */
  label: string;
  variant?: 'ghost' | 'secondary' | 'primary' | 'danger';
}

export function IconButton({ icon, label, variant = 'ghost', className, ...p }: IconButtonProps) {
  return (
    <button
      type="button"
      className={cx('kl-iconbtn', 'kl-btn--' + variant, className)}
      aria-label={label}
      title={label}
      {...p}
    >
      <Icon name={icon} size={22} />
    </button>
  );
}
