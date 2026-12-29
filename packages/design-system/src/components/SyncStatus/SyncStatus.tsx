import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon, type IconName } from '../Icon/Icon';

export type SyncState = 'synced' | 'syncing' | 'offline' | 'outdated';

export interface SyncStatusProps extends CommonProps {
  state?: SyncState;
  /** Events waiting to be sent. Shown with `offline` (always) and `outdated` (when above 0). */
  pending?: number;
  /** Replaces the default (French) text of a state. The pending count stays appended. */
  labels?: Partial<Record<SyncState, string>>;
  /** Text of the pending count. Default « N en attente ». */
  pendingLabel?: (pending: number) => string;
}

export function SyncStatus({
  state = 'synced',
  pending = 0,
  labels,
  pendingLabel = (n) => `${n} en attente`,
  className,
  id,
  'data-testid': testId,
}: SyncStatusProps) {
  const m: Record<SyncState, [IconName, ReactNode, string]> = {
    synced: ['cloud', 'Synchronisé', 'leaf'],
    syncing: ['sync', 'Synchronisation…', 'info'],
    offline: ['offline', 'Hors ligne', 'amber'],
    outdated: [
      'alert',
      // Phones get a shorter default so the header keeps its rows; CSS shows exactly one of the two.
      <>
        <span className="kl-sync__wide">Mise à jour nécessaire</span>
        <span className="kl-sync__narrow">Mise à jour</span>
      </>,
      'amber',
    ],
  };
  const [icon, text, tone] = m[state];
  const count = state === 'offline' || (state === 'outdated' && pending > 0);
  return (
    <span
      className={cx('kl-sync', 'kl-sync--' + state, 'kl-tone-' + tone, className)}
      id={id}
      data-testid={testId}
      role="status"
    >
      <Icon name={icon} size={18} />
      <span>
        {labels?.[state] ?? text}
        {count && ` · ${pendingLabel(pending)}`}
      </span>
    </span>
  );
}
