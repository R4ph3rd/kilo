import type { ReactNode } from 'react';
import type { CommonProps } from '../../internal/cx';
import { Badge as UiBadge } from '../../ui/badge';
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
    <UiBadge tone={tone} className={className} id={id} data-testid={testId}>
      {icon && <Icon name={icon} size={14} />}
      {children}
    </UiBadge>
  );
}
