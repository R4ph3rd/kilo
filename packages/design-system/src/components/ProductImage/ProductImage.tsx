import { useCallback, useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import {
  CategoryIllustration,
  type StoreCategory,
} from '../CategoryIllustration/CategoryIllustration';

export interface ProductImageProps extends CommonProps {
  /** Photo URL. Without it, or when it fails to load, the category illustration is shown. */
  src?: string;
  /** Alternative text of the photo (the product name). Empty string marks it decorative. */
  alt: string;
  /** Illustration used as the fallback. Default `autre`. */
  category?: StoreCategory;
  /** Box shape: `square` 1/1, `landscape` 4/3, `wide` 16/9. Default `square`. */
  ratio?: 'square' | 'landscape' | 'wide';
  /** Load immediately (first screen, hero). Default: lazy. */
  eager?: boolean;
  /** Dim the picture (out of stock). */
  dimmed?: boolean;
  /** Fill the height of the parent instead of following a ratio (hero banner). */
  fill?: boolean;
}

/** Aspect-ratio box around a lazy `<img>` (photo first, cover crop, subtle skeleton while loading). No layout shift, the category illustration is only the fallback when there is no photo or it fails. */
export function ProductImage({
  src,
  alt,
  category = 'autre',
  ratio = 'square',
  eager,
  dimmed,
  fill,
  className,
  id,
  'data-testid': testId,
}: ProductImageProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const showPhoto = !!src && failed !== src;
  // A cached image can be complete before React attaches onLoad.
  const ref = useCallback(
    (img: HTMLImageElement | null) => {
      if (img?.complete && img.naturalWidth > 0) setLoaded(src ?? null);
    },
    [src],
  );
  const loading = showPhoto && loaded !== src;
  return (
    <div
      className={cx(
        'kl-pimg',
        'kl-pimg--' + ratio,
        fill && 'kl-pimg--fill',
        dimmed && 'kl-pimg--dim',
        loading && 'kl-pimg--loading',
        className,
      )}
      id={id}
      data-testid={testId}
    >
      {showPhoto ? (
        <img
          ref={ref}
          src={src}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setLoaded(src ?? null)}
          onError={() => setFailed(src ?? null)}
        />
      ) : (
        <CategoryIllustration category={category} label={alt || undefined} />
      )}
    </div>
  );
}
