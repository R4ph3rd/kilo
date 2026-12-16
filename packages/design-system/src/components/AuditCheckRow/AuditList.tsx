import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface AuditListProps extends CommonProps {
  /** Accessible name of the list (already translated), for example « Contrôles de conformité ». */
  'aria-label'?: string;
  /** `AuditCheckRow` items. */
  children?: ReactNode;
}

/** `ul` of the Conformité audit: list semantics for `AuditCheckRow` children, token spacing. */
export function AuditList({
  children,
  className,
  id,
  'data-testid': testId,
  'aria-label': ariaLabel,
}: AuditListProps) {
  return (
    <ul
      className={cx('kl-audit-list', className)}
      id={id}
      data-testid={testId}
      aria-label={ariaLabel}
    >
      {children}
    </ul>
  );
}
