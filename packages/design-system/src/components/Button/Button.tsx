import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Button as UiButton } from '../../ui/button';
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
  const iconSize = size === 'xl' ? 26 : size === 'sm' ? 16 : 20;
  return (
    <UiButton variant={variant} size={size} block={block} className={className} {...p}>
      {icon && <Icon name={icon} size={iconSize} />}
      <span>{children}</span>
      {iconEnd && <Icon name={iconEnd} size={iconSize} />}
    </UiButton>
  );
}
