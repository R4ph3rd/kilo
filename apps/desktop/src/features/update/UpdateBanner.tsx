import { Banner, Button, Inline } from '@kilo/design-system';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Route } from '../../app/router';
import { useServices } from '../../app/services';
import { isTicketHeld, subscribeTicket, ticketInProgress } from '../../app/ticket';
import { canOpen } from '../../app/access';
import { t } from '../../i18n';
import { useUpdates } from './context';

/**
 * « Nouvelle version disponible » above the sections of a manager. Never on the sale screen (a
 * banner that comes and goes would move the tiles under the finger) nor while a ticket is open.
 */
export function UpdateBanner({ route }: { route: Route }) {
  const { drafts, session } = useServices();
  const { update, snoozed, error, snooze, requestInstall } = useUpdates();
  const held = useSyncExternalStore(subscribeTicket, isTicketHeld);
  const [clear, setClear] = useState<Route | null>(null);
  const role = session.user?.role;
  const wanted =
    update !== null &&
    // Settings has its own « Mises à jour » panel.
    route !== 'sale' &&
    route !== 'settings' &&
    role !== undefined &&
    canOpen(role, 'settings');

  useEffect(() => {
    if (!wanted || held) return;
    let alive = true;
    void ticketInProgress(drafts).then((busy) => {
      if (alive) setClear(busy ? null : route);
    });
    return () => {
      alive = false;
      setClear(null);
    };
  }, [wanted, held, route, drafts]);

  // A refused or failed installation is said whatever « Plus tard » hid.
  if (!wanted || held || clear !== route || (snoozed && !error)) return null;
  return (
    <Banner
      tone={error ? 'danger' : 'info'}
      title={error ?? t('update.available', { version: update.version })}
      action={
        <Inline>
          <Button variant="secondary" onClick={requestInstall}>
            {t('update.install')}
          </Button>
          <Button variant="ghost" onClick={snooze}>
            {t('update.later')}
          </Button>
        </Inline>
      }
    />
  );
}
