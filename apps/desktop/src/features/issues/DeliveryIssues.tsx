import { Stack } from '@kilo/design-system';
import { can } from '@kilo/db';
import { useKiloQuery, useServices } from '../../app/services';
import { CaseCard } from './CaseCard';
import { deliveryCaseText, readDeliveryIssues } from './model';

/**
 * Every open case of one delivery. On an open delivery there is nothing to close: removing the
 * wrong version of the line makes the warning go.
 */
export function DeliveryIssues({
  deliveryId,
  onSettle,
}: {
  deliveryId: string;
  onSettle?: (issueId: string) => void;
}) {
  const { session, identity } = useServices();
  const all = useKiloQuery(readDeliveryIssues);
  const cases = all?.filter((i) => i.deliveryId === deliveryId) ?? [];
  if (cases.length === 0) return null;
  const allowed = session.user !== null && can(session.user.role, 'receive');
  return (
    <Stack gap={3} data-testid="delivery-issues">
      {cases.map((i) => (
        <CaseCard
          key={i.issueId}
          text={deliveryCaseText(i, identity?.deviceId, !onSettle)}
          {...(onSettle && allowed ? { onSettle: () => onSettle(i.issueId) } : {})}
        />
      ))}
    </Stack>
  );
}
