import { cx, type CommonProps } from '../../internal/cx';
import type { StoreCategory } from '../CategoryIllustration/CategoryIllustration';
import { ProductImage } from '../ProductImage/ProductImage';

export interface Plate {
  /** Transparent cut-out (contained on the round plate with a soft ground shadow, never cropped). Without it, or if it fails, the plate shows the category tint only. */
  src?: string;
  /** Alternative text. Empty string marks the plate decorative. */
  alt: string;
  /** Tint of the plate surface. Default `autre`. */
  category?: StoreCategory;
}

export interface PlateClusterProps extends CommonProps {
  /** Two to four plates, the first being the largest. Extra plates are ignored, a single plate is centred. */
  plates: Plate[];
  /** Load the photos immediately (first screen). Default true: a cluster is the hero media. */
  eager?: boolean;
}

/** Overlapping round plates with a warm rim and a soft shadow, a transparent produce cut-out sitting on each. They float gently (not under reduced motion). */
export function PlateCluster({
  plates,
  eager = true,
  className,
  id,
  'data-testid': testId,
}: PlateClusterProps) {
  const shown = plates.slice(0, 4);
  return (
    <div
      className={cx('kl-plates', 'kl-plates--n' + shown.length, className)}
      id={id}
      data-testid={testId}
    >
      {shown.map((p, i) => (
        <div key={i} className={cx('kl-plate', 'kl-plate--' + (i + 1))}>
          <ProductImage
            src={p.src}
            alt={p.alt}
            category={p.category}
            fit="contain"
            eager={eager}
            fill
          />
        </div>
      ))}
    </div>
  );
}
