import { Stack, Toast } from '@kilo/design-system';
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { useKiloQuery, useServices } from '../../app/services';
import { DeliveryStart } from './DeliveryStart';
import { readReceiving } from './model';
import { Workspace } from './Workspace';

const TOAST_MS = 4000;

export function ReceivingScreen() {
  const { kilo, lookup } = useServices();
  const data = useKiloQuery(readReceiving);
  const [selected, setSelected] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!kilo || !data) return null;
  const info = selected ? data.deliveries.find((d) => d.delivery.id === selected) : undefined;
  return (
    <Stack gap={4}>
      {toast && <Toast>{toast}</Toast>}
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
            setToast(t('receiving.validate.done', { lots, labels }));
          }}
        />
      ) : (
        <DeliveryStart kilo={kilo} data={data} onOpen={setSelected} />
      )}
    </Stack>
  );
}
