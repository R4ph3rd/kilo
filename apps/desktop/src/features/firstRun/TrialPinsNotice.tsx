import { Banner, Inline } from '@kilo/design-system';
import type { PilotDataset } from '@kilo/db';
import { t } from '../../i18n';
import { TrialAccounts } from '../settings/TrialDatasetPanel';

/** End of a trial load: the warning on the public PINs and the accounts created. */
export function TrialPinsNotice({
  managerName,
  accounts,
}: {
  managerName: string;
  accounts: PilotDataset['users'];
}) {
  return (
    <>
      <Banner tone="warning" title={t('firstRun.ready.pins.title')}>
        {t('firstRun.ready.pins.body', { name: managerName })}
      </Banner>
      <Inline justify="center">
        <TrialAccounts accounts={accounts} />
      </Inline>
    </>
  );
}
