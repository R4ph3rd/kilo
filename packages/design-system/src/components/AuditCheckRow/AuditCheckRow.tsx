import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import type { IconName } from '../Icon/Icon';

export type AuditCheckStatus = 'ok' | 'warning' | 'fail';

export interface AuditCheckRowProps extends CommonProps {
  /** Name of the check, for example « Chaîne de hachage des tickets ». */
  name: string;
  status: AuditCheckStatus;
  /** Result detail (already translated), for example « 1 284 tickets vérifiés ». */
  detail?: string;
  /** Optional action (a Button) shown at the end, for example « Voir ». */
  action?: ReactNode;
  /** Status words (already translated). */
  labels?: Partial<Record<AuditCheckStatus, string>>;
}

const STATUS: Record<AuditCheckStatus, { tone: 'leaf' | 'amber' | 'danger'; icon: IconName }> = {
  ok: { tone: 'leaf', icon: 'check' },
  warning: { tone: 'amber', icon: 'alert' },
  fail: { tone: 'danger', icon: 'alert' },
};
const WORDS: Record<AuditCheckStatus, string> = {
  ok: 'Conforme',
  warning: 'À vérifier',
  fail: 'Non conforme',
};

/** One row of the Conformité audit: name, status badge (icon and word), detail, optional action. */
export function AuditCheckRow({
  name,
  status,
  detail,
  action,
  labels,
  className,
  id,
  'data-testid': testId,
}: AuditCheckRowProps) {
  const s = STATUS[status];
  return (
    <li
      className={cx('kl-audit', 'is-' + status, className)}
      id={id}
      data-testid={testId}
      role={status === 'fail' ? 'alert' : undefined}
    >
      <div>
        <b>{name}</b>
        {detail && <small>{detail}</small>}
      </div>
      <Badge tone={s.tone} icon={s.icon}>
        {labels?.[status] ?? WORDS[status]}
      </Badge>
      {action}
    </li>
  );
}
