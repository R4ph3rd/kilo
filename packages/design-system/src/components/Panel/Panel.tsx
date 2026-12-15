import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { space, vars, type SpaceStep } from '../../internal/space';

export interface PanelProps extends CommonProps {
  /** Optional heading rendered with the `heading` type style. */
  title?: string;
  /** `sunken` for recessed areas (pinned zone, filters). */
  tone?: 'default' | 'sunken';
  /** Adds the card shadow. */
  raised?: boolean;
  /** Inner padding, a step of the spacing scale. Default 4. */
  padding?: SpaceStep;
  children?: ReactNode;
}

/** Surface container for screen regions. Token-only. */
export function Panel({
  title,
  tone = 'default',
  raised,
  padding,
  children,
  className,
  id,
  'data-testid': testId,
}: PanelProps) {
  return (
    <section
      className={cx(
        'kl-panel',
        tone === 'sunken' && 'kl-panel--sunken',
        raised && 'kl-panel--raised',
        className,
      )}
      id={id}
      data-testid={testId}
      style={padding ? vars({ '--kl-pad': space(padding) }) : undefined}
    >
      {title && <h3 className="heading kl-panel__title">{title}</h3>}
      {children}
    </section>
  );
}
