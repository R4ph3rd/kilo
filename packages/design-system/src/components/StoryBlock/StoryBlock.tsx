import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface StoryStat {
  /** The big figure, already formatted (« 70 % »). */
  value: string;
  /** What it counts (« de nos produits en vrac »). */
  label: string;
}

export interface StoryBlockProps extends CommonProps {
  /** Picture side (a `ProductImage`, `fit="contain"` for a produce cut-out on its soft tint). Rounded and clipped by the block. */
  media: ReactNode;
  headline: string;
  /** Paragraph(s). */
  children?: ReactNode;
  stat?: StoryStat;
  /** Side of the media from md. Default `left`; alternate left and right down the page. Phones always show the media first. */
  side?: 'left' | 'right';
  /** Heading level. Default 2. */
  level?: 2 | 3;
}

/** Image and text block with an optional big statistic. Alternate `side` for the zig-zag. */
export function StoryBlock({
  media,
  headline,
  children,
  stat,
  side = 'left',
  level = 2,
  className,
  id,
  'data-testid': testId,
}: StoryBlockProps) {
  const H = `h${level}` as 'h2' | 'h3';
  return (
    <section
      className={cx('kl-story', 'kl-story--' + side, className)}
      id={id}
      data-testid={testId}
    >
      <div className="kl-story__media">{media}</div>
      <div className="kl-story__text">
        {stat && (
          <p className="kl-story__stat">
            <span className="kl-story__value">{stat.value}</span>
            <span className="kl-story__label">{stat.label}</span>
          </p>
        )}
        <H className="kl-story__headline">{headline}</H>
        {children && <div className="kl-story__body">{children}</div>}
      </div>
    </section>
  );
}
