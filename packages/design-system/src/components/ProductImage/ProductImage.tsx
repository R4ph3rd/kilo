import { useCallback, useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import {
  CategoryIllustration,
  type StoreCategory,
} from '../CategoryIllustration/CategoryIllustration';

export interface ProductImageProps extends CommonProps {
  /** Picture URL. Without it, or when it fails to load, a calm text-first placeholder is shown (tint and category label, no picture, no illustration). */
  src?: string;
  /** Alternative text of the photo (the product name). Empty string marks it decorative. */
  alt: string;
  /** Category: gives the tint of the surface (and the illustration when `fallback="illustration"`). Default `autre`. */
  category?: StoreCategory;
  /** Small caps label of the placeholder (« Vrac salé »). Without it the placeholder is the tint alone. */
  categoryLabel?: string;
  /** `contain`: transparent cut-out, whole subject visible with inner padding, on the soft category tint and a ground shadow. `cover`: photo cropped to the box (default). */
  fit?: 'cover' | 'contain';
  /** When there is no picture: `text` placeholder (default) or the category `illustration` (aisle tiles, hero banners only). */
  fallback?: 'text' | 'illustration';
  /** Box shape: `square` 1/1, `landscape` 4/3, `wide` 16/9. Default `square`. */
  ratio?: 'square' | 'landscape' | 'wide';
  /** Load immediately (first screen, hero). Default: lazy. */
  eager?: boolean;
  /** Dim the picture (out of stock). */
  dimmed?: boolean;
  /** Fill the height of the parent instead of following a ratio (hero banner). */
  fill?: boolean;
}

/** Aspect-ratio box around a lazy `<img>`: cut-out (`fit="contain"`) on a soft tint or cropped photo, subtle skeleton while loading. No layout shift. Without a picture (or if it fails) it shows a text-first tinted placeholder, never an illustration (unless `fallback="illustration"`). */
export function ProductImage({
  src,
  alt,
  category = 'autre',
  categoryLabel,
  fit = 'cover',
  fallback = 'text',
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
        'kl-pimg--cat-' + category,
        showPhoto && fit === 'contain' && 'kl-pimg--contain',
        !showPhoto && 'kl-pimg--empty',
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
      ) : fallback === 'illustration' ? (
        <CategoryIllustration category={category} label={alt || undefined} />
      ) : (
        categoryLabel && (
          <span className="kl-pimg__ph" aria-hidden="true">
            {categoryLabel}
          </span>
        )
      )}
    </div>
  );
}
