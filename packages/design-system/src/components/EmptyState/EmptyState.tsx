import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon, type IconName } from '../Icon/Icon';

export interface EmptyStateProps extends CommonProps {
  icon?: IconName;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}

export function EmptyState({
  icon = 'box',
  title,
  children,
  action,
  className,
  id,
  'data-testid': testId,
}: EmptyStateProps) {
  return (
    <div className={cx('kl-empty', className)} id={id} data-testid={testId}>
      <span className="kl-empty__disc">
        <Icon name={icon} size={32} />
      </span>
      <h3 className="heading">{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}
