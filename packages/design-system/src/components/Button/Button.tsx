import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from '../../internal/cx';
import { Icon, type IconName } from '../Icon/Icon';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: 'primary' | 'pay' | 'secondary' | 'ghost' | 'danger' | 'danger-outline';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  icon?: IconName;
  /** Icon rendered after the label (e.g. `external` for links that leave the app). */
  iconEnd?: IconName;
  block?: boolean;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  iconEnd,
  block,
  children,
  className,
  ...p
}: ButtonProps) {
  return (
    <button
      type="button"
      className={cx(
        'kl-btn',
        'kl-btn--' + variant,
        'kl-btn--' + size,
        block && 'kl-block',
        className,
      )}
      {...p}
    >
      {icon && <Icon name={icon} size={size === 'xl' ? 26 : size === 'sm' ? 16 : 20} />}
      <span>{children}</span>
      {iconEnd && <Icon name={iconEnd} size={size === 'xl' ? 26 : size === 'sm' ? 16 : 20} />}
    </button>
  );
}
