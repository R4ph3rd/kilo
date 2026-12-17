import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface ContainerProps extends CommonProps {
  children: ReactNode;
  /** Vertical rhythm between the children, as a space step. Default none. */
  gap?: 4 | 6 | 8 | 10 | 12;
}

/** Centred page column (max `size-content-w`) with responsive gutters: `space-4` on phones, `space-6` from md, `space-10` from xl. */
export function Container({ children, gap, className, id, 'data-testid': testId }: ContainerProps) {
  return (
    <div
      className={cx('kl-container', gap && 'kl-container--gap-' + gap, className)}
      id={id}
      data-testid={testId}
    >
      {children}
    </div>
  );
}
