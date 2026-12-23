import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { space, vars, type SpaceStep } from '../../internal/space';
import type { SizeToken } from '../../tokens/tokens';

export interface StackProps extends CommonProps {
  /** Vertical gap, a step of the spacing scale. Default 3. */
  gap?: SpaceStep;
  /** Caps the width with a size token (for example `size-form-w` for a form); the stack hugs the left. */
  maxWidth?: SizeToken;
  children?: ReactNode;
}

/** Vertical flow layout. Token-only: no CSS values needed in app code. */
export function Stack({
  gap,
  maxWidth,
  children,
  className,
  id,
  'data-testid': testId,
}: StackProps) {
  return (
    <div
      className={cx('kl-stack-l', className)}
      id={id}
      data-testid={testId}
      style={
        gap || maxWidth
          ? vars({
              '--kl-gap': gap ? space(gap) : undefined,
              '--kl-max': maxWidth ? `var(--${maxWidth})` : undefined,
            })
          : undefined
      }
    >
      {children}
    </div>
  );
}
