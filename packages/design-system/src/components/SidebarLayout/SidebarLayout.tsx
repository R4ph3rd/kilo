import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface SidebarLayoutProps extends CommonProps {
  /** Side content: usually `CategoryNav`. Above the content on phones, a sticky column of `size-aside-w` from md. */
  aside: ReactNode;
  /** Accessible name of the side region (« Catégories »). */
  asideLabel?: string;
  children: ReactNode;
}

/** Two-column storefront page: side column and main content. Stacked on phones. */
export function SidebarLayout({
  aside,
  asideLabel,
  children,
  className,
  id,
  'data-testid': testId,
}: SidebarLayoutProps) {
  return (
    <div className={cx('kl-side', className)} id={id} data-testid={testId}>
      <aside className="kl-side__aside" aria-label={asideLabel}>
        {aside}
      </aside>
      <div className="kl-side__main">{children}</div>
    </div>
  );
}
