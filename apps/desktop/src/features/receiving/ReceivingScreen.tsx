import { Banner, Button, Inline, Stack } from '@kilo/design-system';
import { useState } from 'react';
import { canOpen, isMobileIdentity } from '../../app/access';
import { navigate } from '../../app/router';
import { t } from '../../i18n';
import { useKiloQuery, useServices } from '../../app/services';
import { DeliveryStart } from './DeliveryStart';
import { readReceiving } from './model';
import { Workspace, type NotRemembered } from './Workspace';

export function ReceivingScreen() {
  const { kilo, lookup, session, identity } = useServices();
  // Kept while the screen lives: scanned lines go without a question, removals are followed up.
  const [autoAdded] = useState(() => new Set<string>());
  const [removedIn, setRemovedIn] = useState<string[]>([]);
  const [refused, setRefused] = useState<string[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const data = useKiloQuery(readReceiving);
  const [selected, setSelected] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [notRemembered, setNotRemembered] = useState<NotRemembered[]>([]);

  if (!kilo || !data) return null;
  const info = selected ? data.deliveries.find((d) => d.delivery.id === selected) : undefined;
  const stale = data.deliveries.filter(
    (d) =>
      !dismissed.includes(d.delivery.id) &&
      (refused.includes(d.delivery.id) ||
        (removedIn.includes(d.delivery.id) &&
          data.validatedDespiteRemoval.includes(d.delivery.id))),
  );
  const canCorrect =
    session.user !== null && canOpen(session.user.role, 'stock', isMobileIdentity(identity));
  return (
    <Stack gap={4}>
      {stale.map((d) => (
        <Banner
          key={d.delivery.id}
          tone="warning"
          title={t('receiving.removedButValidated.named', {
            number: d.delivery.deliveryNoteNumber,
          })}
          action={
            <Inline gap={3}>
              {canCorrect && (
                <Button variant="secondary" icon="box" onClick={() => navigate('stock')}>
                  {t('receiving.removedButValidated.open')}
                </Button>
              )}
              <Button variant="ghost" onClick={() => setDismissed((c) => [...c, d.delivery.id])}>
                {t('common.ok')}
              </Button>
            </Inline>
          }
        >
          {t('receiving.removedButValidated.body')}
        </Banner>
      ))}
      {notRemembered.length > 0 && (
        <Banner
          tone="warning"
          title={t('receiving.notRemembered.title')}
          action={
            <Button variant="secondary" onClick={() => setNotRemembered([])}>
              {t('common.ok')}
            </Button>
          }
        >
          {notRemembered.map((c) => t('receiving.notRemembered.line', { ...c })).join(' ')}
        </Banner>
      )}
      {info && info.delivery.status === 'open' ? (
        <Workspace
          key={info.delivery.id}
          kilo={kilo}
          lookup={lookup}
          info={info}
          data={data}
          autoAdded={autoAdded}
          onLineRemoved={() => setRemovedIn((c) => [...c, info.delivery.id])}
          onValidatedElsewhere={() => setRefused((c) => [...c, info.delivery.id])}
          onClose={() => setSelected(null)}
          onValidated={({ lots, labels, notRemembered: codes }) => {
            setSelected(null);
            setNotRemembered(codes);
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
