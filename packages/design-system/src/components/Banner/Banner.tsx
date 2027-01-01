import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon, type IconName } from '../Icon/Icon';

export type BannerTone = 'info' | 'success' | 'warning' | 'danger';

export interface BannerProps extends CommonProps {
  tone?: BannerTone;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

const BANNER_ICON: Record<BannerTone, IconName> = {
  info: 'info',
  success: 'check',
  warning: 'alert',
  danger: 'alert',
};
const BANNER_TONE = { info: 'info', success: 'leaf', warning: 'amber', danger: 'danger' } as const;

export function Banner({
  tone = 'info',
  title,
  children,
  action,
  className,
  id,
  'data-testid': testId,
}: BannerProps) {
  return (
    <div
      data-kl="Banner"
      className={cx('kl-banner', 'kl-tone-' + BANNER_TONE[tone], className)}
      id={id}
      data-testid={testId}
      role={tone === 'danger' ? 'alert' : 'status'}
    >
      <Icon name={BANNER_ICON[tone]} size={22} />
      <div>
        <strong>{title}</strong>
        {children && <p>{children}</p>}
      </div>
      {action}
    </div>
  );
}
