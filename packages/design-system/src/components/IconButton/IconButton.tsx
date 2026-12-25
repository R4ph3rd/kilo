import type { ButtonHTMLAttributes } from 'react';
import { Button as UiButton } from '../../ui/button';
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
    <UiButton
      variant={variant}
      size="icon"
      className={className}
      aria-label={label}
      title={label}
      {...p}
    >
      <Icon name={icon} size={22} />
    </UiButton>
  );
}
