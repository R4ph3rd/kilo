import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon, type IconName } from '../Icon/Icon';

export type Tone = 'neutral' | 'leaf' | 'blush' | 'lilac' | 'citrus' | 'amber' | 'info' | 'danger';

export interface BadgeProps extends CommonProps {
  tone?: Tone;
  icon?: IconName;
  children: ReactNode;
}

export function Badge({
  tone = 'neutral',
  icon,
  children,
  className,
  id,
  'data-testid': testId,
}: BadgeProps) {
  return (
    <span className={cx('kl-badge', 'kl-tone-' + tone, className)} id={id} data-testid={testId}>
      {icon && <Icon name={icon} size={14} />}
      {children}
    </span>
  );
}
