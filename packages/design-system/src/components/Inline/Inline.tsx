import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { space, vars, type SpaceStep } from '../../internal/space';

export interface InlineProps extends CommonProps {
  /** Horizontal gap, a step of the spacing scale. Default 3. */
  gap?: SpaceStep;
  /** Wrap onto several lines (default true). */
  wrap?: boolean;
  align?: 'center' | 'start' | 'end' | 'stretch';
  justify?: 'start' | 'between' | 'center' | 'end';
  children?: ReactNode;
}

/** Horizontal flow layout. Token-only: no CSS values needed in app code. */
export function Inline({
  gap,
  wrap = true,
  align = 'center',
  justify = 'start',
  children,
  className,
  id,
  'data-testid': testId,
}: InlineProps) {
  return (
    <div
      className={cx(
        'kl-inline',
        !wrap && 'kl-inline--nowrap',
        align !== 'center' && 'kl-inline--' + align,
        justify === 'between' && 'kl-inline--between',
        justify === 'center' && 'kl-inline--center',
        justify === 'end' && 'kl-inline--endx',
        className,
      )}
      id={id}
      data-testid={testId}
      style={gap ? vars({ '--kl-gap': space(gap) }) : undefined}
    >
      {children}
    </div>
  );
}
