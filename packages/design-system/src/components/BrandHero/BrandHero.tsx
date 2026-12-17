import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';

export interface BrandHeroProps extends CommonProps {
  /** Headline lines (three is the design), set as one h1 in big tight uppercase display type. */
  headline: string[];
  /** Short tick-marked lines under the headline (« Nouveau : ... »). */
  kicker?: string[];
  /** Call to action label (dark button). */
  ctaLabel: string;
  ctaHref?: string;
  onCta?: () => void;
  /** Small reassurance line under the button (« Sans compte. Retrait en magasin. »). */
  note?: string;
  /** Media slot, usually a `PlateCluster` (below the text on phones, to the right from md). */
  media?: ReactNode;
  /** Big playful word on the media, rotated, decorative (« Miam »). */
  stampWord?: string;
}

/** Full-bleed saturated hero: huge headline, tick-marked kicker, one dark CTA, note and a media slot. Place it directly under `StoreHeader`, outside `Container`. */
export function BrandHero({
  headline,
  kicker,
  ctaLabel,
  ctaHref,
  onCta,
  note,
  media,
  stampWord,
  className,
  id,
  'data-testid': testId,
}: BrandHeroProps) {
  return (
    <section className={cx('kl-bhero', className)} id={id} data-testid={testId}>
      <div className="kl-bhero__inner">
        <div className="kl-bhero__text">
          <h1 className="kl-bhero__title">
            {headline.map((line, i) => (
              <span key={i} className="kl-bhero__line">
                {line}
              </span>
            ))}
          </h1>
          {kicker && kicker.length > 0 && (
            <ul className="kl-bhero__kicker">
              {kicker.map((k) => (
                <li key={k}>
                  <Icon name="check" size={20} />
                  <span>{k}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="kl-bhero__action">
            {ctaHref ? (
              <a className="kl-btn kl-btn--primary kl-btn--lg kl-bhero__cta" href={ctaHref}>
                <span>{ctaLabel}</span>
              </a>
            ) : (
              <Button variant="primary" size="lg" onClick={onCta} className="kl-bhero__cta">
                {ctaLabel}
              </Button>
            )}
            {note && <p className="kl-bhero__note">{note}</p>}
          </div>
        </div>
        {media && (
          <div className="kl-bhero__media">
            {media}
            {stampWord && (
              <span className="kl-bhero__stamp" aria-hidden="true">
                {stampWord}
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
