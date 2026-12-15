import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon, type IconName } from '../Icon/Icon';

export interface ToastProps extends CommonProps {
  children: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  icon?: IconName;
}

export function Toast({
  children,
  actionLabel,
  onAction,
  icon = 'check',
  className,
  id,
  'data-testid': testId,
}: ToastProps) {
  return (
    <div className={cx('kl-toast', className)} id={id} data-testid={testId} role="status">
      <Icon name={icon} />
      <span>{children}</span>
      {actionLabel && (
        <button type="button" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
