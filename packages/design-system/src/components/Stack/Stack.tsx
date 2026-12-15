import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { space, vars, type SpaceStep } from '../../internal/space';

export interface StackProps extends CommonProps {
  /** Vertical gap, a step of the spacing scale. Default 3. */
  gap?: SpaceStep;
  children?: ReactNode;
}

/** Vertical flow layout. Token-only: no CSS values needed in app code. */
export function Stack({ gap, children, className, id, 'data-testid': testId }: StackProps) {
  return (
    <div
      className={cx('kl-stack-l', className)}
      id={id}
      data-testid={testId}
      style={gap ? vars({ '--kl-gap': space(gap) }) : undefined}
    >
      {children}
    </div>
  );
}
