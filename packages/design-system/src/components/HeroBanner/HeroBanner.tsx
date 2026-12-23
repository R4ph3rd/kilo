import { useEffect, useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Button } from '../Button/Button';
import type { StoreCategory } from '../CategoryIllustration/CategoryIllustration';
import { IconButton } from '../IconButton/IconButton';
import { ProductImage } from '../ProductImage/ProductImage';

export interface HeroSlide {
  id: string;
  title: string;
  text?: string;
  imageSrc?: string;
  imageAlt?: string;
  /** Illustration when a `cover` slide has no photo. */
  category?: StoreCategory;
  /** Background of the text side. Default `leaf`. */
  tone?: 'leaf' | 'blush' | 'lilac' | 'amber';
  ctaLabel?: string;
  /** Link target of the call to action. */
  ctaHref?: string;
  onCta?: () => void;
  /** Picture fit of this slide, overrides the banner `fit`. */
  fit?: 'cover' | 'contain';
}

export interface HeroBannerLabels {
  region: string;
  previous: string;
  next: string;
  /** « Aller à la bannière 2 sur 3 » */
  goTo: (n: number, total: number) => string;
  /** Slide group name « 2 sur 3 » */
  slide: (n: number, total: number) => string;
}

const DEFAULT_LABELS: HeroBannerLabels = {
  region: 'Offres du moment',
  previous: 'Bannière précédente',
  next: 'Bannière suivante',
  goTo: (n, total) => `Aller à la bannière ${n} sur ${total}`,
  slide: (n, total) => `${n} sur ${total}`,
};

export interface HeroBannerProps extends CommonProps {
  slides: HeroSlide[];
  /** `contain`: transparent cut-out, whole subject visible on the slide tone with a ground shadow; a slide without `imageSrc` shows the tone alone. `cover` (default): photo cropped to the media box, category illustration without `imageSrc`. A slide `fit` wins. */
  fit?: 'cover' | 'contain';
  /** Controlled index. */
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  /** Milliseconds between slides. 0 or absent: manual only. Never rotates when the user prefers reduced motion, or while hovered or focused. */
  autoplayMs?: number;
  labels?: Partial<HeroBannerLabels>;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
}

/** Promo banner carousel. One slide: no controls. Keyboard accessible, no swipe needed. */
export function HeroBanner({
  slides,
  fit = 'cover',
  index,
  defaultIndex = 0,
  onIndexChange,
  autoplayMs = 0,
  labels,
  className,
  id,
  'data-testid': testId,
}: HeroBannerProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const [inner, setInner] = useState(defaultIndex);
  const [paused, setPaused] = useState(false);
  const total = slides.length;
  const cur = total ? (((index ?? inner) % total) + total) % total : 0;
  const go = (n: number) => {
    const next = ((n % total) + total) % total;
    setInner(next);
    onIndexChange?.(next);
  };
  useEffect(() => {
    if (!autoplayMs || total < 2 || paused || prefersReducedMotion()) return;
    const t = setTimeout(() => go(cur + 1), autoplayMs);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoplayMs, total, paused, cur]);
  if (!total) return null;
  const multi = total > 1;
  return (
    <section
      className={cx('kl-hero', className)}
      id={id}
      data-testid={testId}
      aria-roledescription="carrousel"
      aria-label={l.region}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {slides.map((s, i) => {
        const slideFit = s.fit ?? fit;
        const contain = slideFit === 'contain';
        return (
          <div
            key={s.id}
            className={cx('kl-hero__slide', 'kl-tone-' + (s.tone ?? 'leaf'))}
            role={multi ? 'group' : undefined}
            aria-roledescription={multi ? 'diapositive' : undefined}
            aria-label={multi ? l.slide(i + 1, total) : undefined}
            hidden={i !== cur}
          >
            <div className="kl-hero__text">
              <h2 className="kl-hero__title">{s.title}</h2>
              {s.text && <p className="kl-hero__lead">{s.text}</p>}
              {s.ctaLabel &&
                (s.ctaHref ? (
                  <a className="kl-btn kl-btn--primary kl-btn--lg kl-hero__cta" href={s.ctaHref}>
                    <span>{s.ctaLabel}</span>
                  </a>
                ) : (
                  <Button variant="primary" size="lg" onClick={s.onCta} className="kl-hero__cta">
                    {s.ctaLabel}
                  </Button>
                ))}
            </div>
            <div className={cx('kl-hero__media', contain && 'kl-hero__media--contain')}>
              {/* A `contain` slide without a picture stays empty: the slide tone only (D10). */}
              {(s.imageSrc || !contain) && (
                <ProductImage
                  src={s.imageSrc}
                  alt={s.imageAlt ?? ''}
                  category={s.category}
                  fallback={contain ? 'text' : 'illustration'}
                  fit={slideFit}
                  eager={i === 0}
                  fill
                />
              )}
            </div>
          </div>
        );
      })}
      {multi && (
        <div className="kl-hero__controls">
          <IconButton
            icon="chevron-left"
            label={l.previous}
            variant="secondary"
            onClick={() => go(cur - 1)}
          />
          <div className="kl-hero__dots">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                className="kl-hero__dot"
                aria-label={l.goTo(i + 1, total)}
                aria-current={i === cur ? 'true' : undefined}
                onClick={() => go(i)}
              />
            ))}
          </div>
          <IconButton
            icon="chevron-right"
            label={l.next}
            variant="secondary"
            onClick={() => go(cur + 1)}
          />
        </div>
      )}
    </section>
  );
}
