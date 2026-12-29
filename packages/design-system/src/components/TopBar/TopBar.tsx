import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon } from '../Icon/Icon';
import { SyncStatus, type SyncState, type SyncStatusProps } from '../SyncStatus/SyncStatus';

export interface TopBarProps extends CommonProps {
  title: string;
  store?: string;
  user?: string;
  sync?: SyncState;
  pending?: number;
  /** `SyncStatus` text overrides, one per state. */
  syncLabels?: SyncStatusProps['labels'];
  /** `SyncStatus` pending count text. */
  syncPendingLabel?: SyncStatusProps['pendingLabel'];
  children?: ReactNode;
}

export function TopBar({
  title,
  store,
  user,
  sync = 'synced',
  pending,
  syncLabels,
  syncPendingLabel,
  children,
  className,
  id,
  'data-testid': testId,
}: TopBarProps) {
  return (
    <header className={cx('kl-topbar', className)} id={id} data-testid={testId}>
      <b className="heading">{title}</b>
      {store && <span className="caption">{store}</span>}
      <div className="kl-topbar__mid">{children}</div>
      <SyncStatus
        state={sync}
        pending={pending}
        labels={syncLabels}
        pendingLabel={syncPendingLabel}
      />
      {user && (
        <span className="kl-user">
          <Icon name="user" />
          {user}
        </span>
      )}
    </header>
  );
}
