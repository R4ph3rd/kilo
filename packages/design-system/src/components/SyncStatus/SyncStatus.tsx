import { cx, type CommonProps } from '../../internal/cx';
import { Icon, type IconName } from '../Icon/Icon';

export type SyncState = 'synced' | 'syncing' | 'offline';

export interface SyncStatusProps extends CommonProps {
  state?: SyncState;
  pending?: number;
}

export function SyncStatus({
  state = 'synced',
  pending = 0,
  className,
  id,
  'data-testid': testId,
}: SyncStatusProps) {
  const m: Record<SyncState, [IconName, string, string]> = {
    synced: ['cloud', 'Synchronisé', 'leaf'],
    syncing: ['sync', 'Synchronisation…', 'info'],
    offline: ['offline', `Hors ligne · ${pending} en attente`, 'amber'],
  };
  const [icon, text, tone] = m[state];
  return (
    <span
      className={cx('kl-sync', 'kl-tone-' + tone, className)}
      id={id}
      data-testid={testId}
      role="status"
    >
      <Icon name={icon} size={18} />
      {text}
    </span>
  );
}
