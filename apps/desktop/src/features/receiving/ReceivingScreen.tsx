import { Stack } from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import { useKiloQuery, useServices } from '../../app/services';
import { DeliveryStart } from './DeliveryStart';
import { readReceiving } from './model';
import { Workspace } from './Workspace';

export function ReceivingScreen() {
  const { kilo, lookup } = useServices();
  const data = useKiloQuery(readReceiving);
  const [selected, setSelected] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (!kilo || !data) return null;
  const info = selected ? data.deliveries.find((d) => d.delivery.id === selected) : undefined;
  return (
    <Stack gap={4}>
      {info && info.delivery.status === 'open' ? (
        <Workspace
          key={info.delivery.id}
          kilo={kilo}
          lookup={lookup}
          info={info}
          data={data}
          onClose={() => setSelected(null)}
          onValidated={({ lots, labels }) => {
            setSelected(null);
            setDone(t('receiving.validate.done', { lots, labels }));
          }}
        />
      ) : (
        <DeliveryStart
          kilo={kilo}
          data={data}
          onOpen={setSelected}
          feedback={done}
          onFeedbackDismiss={() => setDone(null)}
        />
      )}
    </Stack>
  );
}
