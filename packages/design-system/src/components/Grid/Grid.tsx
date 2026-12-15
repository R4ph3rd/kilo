import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { space, vars, type SpaceStep } from '../../internal/space';
import type { SizeToken } from '../../tokens/tokens';

export interface GridProps extends CommonProps {
  gap?: SpaceStep;
  /** Fixed number of equal columns. */
  columns?: number;
  /** Alternative to `columns`: as many columns as fit, each at least this size token wide. */
  min?: SizeToken;
  children?: ReactNode;
}

/** Equal-column grid. Token-only: no CSS values needed in app code. */
export function Grid({
  gap,
  columns,
  min,
  children,
  className,
  id,
  'data-testid': testId,
}: GridProps) {
  const style = vars({
    '--kl-gap': gap ? space(gap) : undefined,
    '--kl-cols': columns ? String(columns) : min ? 'auto-fill' : '1',
    '--kl-min': min && !columns ? `var(--${min})` : undefined,
  });
  return (
    <div className={cx('kl-grid', className)} id={id} data-testid={testId} style={style}>
      {children}
    </div>
  );
}
