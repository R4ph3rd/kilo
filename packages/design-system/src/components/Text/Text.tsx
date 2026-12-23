import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface TextProps extends CommonProps {
  /** `body` 16px (default) or `caption` 14px, the two running-text sizes (R-E2). */
  variant?: 'body' | 'caption';
  /** Secondary text colour (`ink-muted`). */
  muted?: boolean;
  /** Element: `p` (default) or `span`. */
  as?: 'p' | 'span';
  children: ReactNode;
}

/** Running text on the type scale. Use it instead of a raw `p` or `span` with a class. */
export function Text({
  variant = 'body',
  muted,
  as = 'p',
  children,
  className,
  id,
  'data-testid': testId,
}: TextProps) {
  const Tag = as;
  return (
    <Tag
      className={cx('kl-text', 'kl-text--' + variant, muted && 'kl-text--muted', className)}
      id={id}
      data-testid={testId}
    >
      {children}
    </Tag>
  );
}
