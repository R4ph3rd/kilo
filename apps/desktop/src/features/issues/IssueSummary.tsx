import { Button, Inline, Panel, Stack, Text } from '@kilo/design-system';
import { can } from '@kilo/db';
import { navigate } from '../../app/router';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { frDate } from '../../lib/format';
import { readDeliveryIssues, readOpeningConflicts } from './model';

/** Manager's list of everything to check, with a link to each case. Nothing when there is none. */
export function IssueSummary({ onOpenImport }: { onOpenImport: () => void }) {
  const { session } = useServices();
  const deliveries = useKiloQuery(readDeliveryIssues) ?? [];
  const openings = useKiloQuery(readOpeningConflicts) ?? [];
  const count = deliveries.length + openings.length;
  if (count === 0 || !session.user || !can(session.user.role, 'settings')) return null;
  return (
    <Panel title={t('issues.summary.title', { count })} data-testid="issue-summary">
      <Stack gap={3}>
        {deliveries.map((i) => (
          <Inline key={i.issueId} gap={3} justify="between" align="center">
            <Text>
              {t('issues.summary.delivery', {
                number: i.deliveryNoteNumber,
                supplier: i.supplierName,
                date: frDate(i.date),
                what: t(`issues.${i.code}.title`),
              })}
            </Text>
            <Button
              variant="secondary"
              onClick={() => navigate('reception', `delivery/${i.deliveryId}`)}
            >
              {t('issues.summary.openDelivery', { number: i.deliveryNoteNumber })}
            </Button>
          </Inline>
        ))}
        {openings.map((i) => (
          <Inline key={i.issueId} gap={3} justify="between" align="center">
            <Text>
              {t('issues.summary.opening', {
                product: i.productName,
                what: t('issues.opening.title'),
              })}
            </Text>
            <Button variant="secondary" onClick={onOpenImport}>
              {t('issues.summary.openStock', { product: i.productName })}
            </Button>
          </Inline>
        ))}
      </Stack>
    </Panel>
  );
}
