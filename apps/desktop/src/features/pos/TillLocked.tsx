import { Banner, Button, Stack } from '@kilo/design-system';
import { navigate } from '../../app/router';
import { useServices } from '../../app/services';
import { t } from '../../i18n';

/**
 * FISCAL: shown in place of any action that writes a signed record (ticket, refund, Z) when the
 * register key is unavailable. The manager gets a link to Conformité to create a new key.
 */
export function TillLocked() {
  const { session } = useServices();
  const isManager = session.user?.role === 'manager';
  return (
    <Banner tone="danger" title={t('pos.locked.title')} data-testid="till-locked">
      <Stack gap={3}>
        {isManager ? t('pos.locked.manager') : t('pos.locked.cashier')}
        {isManager && (
          <Button variant="primary" onClick={() => navigate('compliance')}>
            {t('pos.locked.link')}
          </Button>
        )}
      </Stack>
    </Banner>
  );
}
