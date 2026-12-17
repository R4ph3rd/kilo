import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import type { BreakpointToken } from '../../tokens/tokens';

export type Breakpoint = BreakpointToken extends `bp-${infer N}` ? N : never;

export interface ShowProps extends CommonProps {
  /** Visible from this breakpoint width up (`md` = 768 and wider). */
  above?: Breakpoint;
  /** Visible below this breakpoint width (`md` = narrower than 768). */
  below?: Breakpoint;
  children: ReactNode;
}

/**
 * CSS-only visibility by viewport width, so app code never writes a media query or a pixel.
 * The wrapper has `display: contents` when visible and is `display: none` otherwise: nothing in the
 * layout moves, and server rendering needs no JavaScript. Hidden content is also removed from the
 * accessibility tree. Prefer one responsive component; use `Show` to swap whole blocks.
 */
export function Show({ above, below, children, className, id, 'data-testid': testId }: ShowProps) {
  return (
    <div
      className={cx(
        'kl-show',
        above && 'kl-show--above-' + above,
        below && 'kl-show--below-' + below,
        className,
      )}
      id={id}
      data-testid={testId}
    >
      {children}
    </div>
  );
}
