import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from '../../internal/cx';
import { Icon, type IconName } from '../Icon/Icon';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: 'primary' | 'pay' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg' | 'xl';
  icon?: IconName;
  /** Icon rendered after the label (e.g. `external` for links that leave the app). */
  iconEnd?: IconName;
  block?: boolean;
  /** Request in flight: disabled, `aria-busy`, spinning icon in place of `icon`. Pass the busy words as `children`. */
  loading?: boolean;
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
  loading,
  disabled,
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
        loading && 'is-loading',
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...p}
    >
      {loading ? (
        <Icon name="sync" size={size === 'xl' ? 26 : 20} />
      ) : (
        icon && <Icon name={icon} size={size === 'xl' ? 26 : 20} />
      )}
      <span>{children}</span>
      {iconEnd && <Icon name={iconEnd} size={size === 'xl' ? 26 : 20} />}
    </button>
  );
}
