import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface ProductDetailProps extends CommonProps {
  /** Large picture (a `ProductImage`). First on phones, left and sticky from md. */
  media: ReactNode;
  /** Title, price, availability, description, actions. */
  children: ReactNode;
  /** Extra block under the media in the sticky column (for example « Retrait en magasin »). */
  aside?: ReactNode;
  /** Full-width block under both columns (related products). */
  footer?: ReactNode;
}

/** Product page layout: balanced two columns from md (media at most `size-detail-media-w`), stacked on phones. */
export function ProductDetail({
  media,
  children,
  aside,
  footer,
  className,
  id,
  'data-testid': testId,
}: ProductDetailProps) {
  return (
    <div className={cx('kl-pdetail', className)} id={id} data-testid={testId}>
      <div className="kl-pdetail__main">
        <div className="kl-pdetail__sticky">
          <div className="kl-pdetail__media">{media}</div>
          {aside && <div className="kl-pdetail__aside">{aside}</div>}
        </div>
        <div className="kl-pdetail__info">{children}</div>
      </div>
      {footer && <div className="kl-pdetail__footer">{footer}</div>}
    </div>
  );
}
