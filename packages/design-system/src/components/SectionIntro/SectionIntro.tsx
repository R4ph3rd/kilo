import { cx, type CommonProps } from '../../internal/cx';

export interface SectionIntroProps extends CommonProps {
  headline: string;
  /** One short paragraph under the headline. */
  lead?: string;
  /** Small uppercase line above the headline. */
  eyebrow?: string;
  /** Heading level. Default 2. */
  level?: 2 | 3;
}

/** Centred big headline and one paragraph, opening a calm section. */
export function SectionIntro({
  headline,
  lead,
  eyebrow,
  level = 2,
  className,
  id,
  'data-testid': testId,
}: SectionIntroProps) {
  const H = `h${level}` as 'h2' | 'h3';
  return (
    <div className={cx('kl-intro', className)} id={id} data-testid={testId}>
      {eyebrow && <p className="kl-intro__eyebrow">{eyebrow}</p>}
      <H className="kl-intro__headline">{headline}</H>
      {lead && <p className="kl-intro__lead">{lead}</p>}
    </div>
  );
}
