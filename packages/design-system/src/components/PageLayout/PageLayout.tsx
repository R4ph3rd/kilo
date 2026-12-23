import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface PageLayoutProps extends CommonProps {
  /** Left rail, usually a `SideNav`. */
  nav?: ReactNode;
  /** Header bar, usually a `TopBar`. */
  top?: ReactNode;
  /** Right column, usually a `TicketPanel`. When set, `children` fills the centre. */
  aside?: ReactNode;
  children?: ReactNode;
}

/** Till page frame: nav on the left, top bar, content in the centre, optional aside on the right. */
export function PageLayout({
  nav,
  top,
  aside,
  children,
  className,
  id,
  'data-testid': testId,
}: PageLayoutProps) {
  return (
    <div
      className={cx(
        'kl-page',
        !nav && 'kl-page--nonav',
        !top && 'kl-page--notop',
        !!aside && 'kl-page--aside',
        className,
      )}
      id={id}
      data-testid={testId}
    >
      {nav && <div className="kl-page__nav">{nav}</div>}
      {top && <div className="kl-page__top">{top}</div>}
      <main className={cx('kl-page__main', !!aside && 'kl-page__main--split')}>
        {aside ? (
          <>
            <div className="kl-page__content">{children}</div>
            <div className="kl-page__aside">{aside}</div>
          </>
        ) : (
          children
        )}
      </main>
    </div>
  );
}
