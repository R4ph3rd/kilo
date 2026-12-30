import { Banner, Button, Inline, Stack } from '@kilo/design-system';
import { useCallback, useState } from 'react';
import { canOpen, isMobileIdentity } from '../../app/access';
import { navigate, parseSubRoute } from '../../app/router';
import { t } from '../../i18n';
import { useKiloQuery, useServices } from '../../app/services';
import { DeliveryStart } from './DeliveryStart';
import type { HeldCode } from './HeldCodes';
import { readReceiving, validatedMessage } from './model';
import { Workspace, type NotRemembered } from './Workspace';

const NONE: HeldCode[] = [];

export function ReceivingScreen() {
  const { kilo, lookup, session, identity } = useServices();
  // Kept while the screen lives: scanned lines go without a question, removals are followed up.
  const [autoAdded] = useState(() => new Set<string>());
  const [removedIn, setRemovedIn] = useState<string[]>([]);
  const [refused, setRefused] = useState<string[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const data = useKiloQuery(readReceiving);
  // `#/reception/delivery/<id>`: the link of a warning opens that delivery.
  // Used once: leaving the delivery opened by the link must not show it again.
  const [linked, setLinked] = useState(
    () => /^delivery\/(.+)$/.exec(parseSubRoute(window.location.hash) ?? '')?.[1] ?? null,
  );
  const [selected, setSelected] = useState<string | null>(linked);
  const [done, setDone] = useState<string | null>(null);
  const [notRemembered, setNotRemembered] = useState<NotRemembered[]>([]);
  // Scanned codes still to handle, by delivery; '' before any delivery is open.
  const [held, setHeld] = useState<Record<string, HeldCode[]>>({});
  const onHeld = useCallback(
    (key: string, codes: HeldCode[]) => setHeld((cur) => ({ ...cur, [key]: codes })),
    [],
  );
  const heldInDelivery = useCallback(
    (codes: HeldCode[]) => onHeld(selected ?? '', codes),
    [onHeld, selected],
  );
  const onLateScan = useCallback(
    (raw: string) => setHeld((cur) => ({ ...cur, '': [...(cur[''] ?? []), { raw }] })),
    [],
  );
  const open = (deliveryId: string) => {
    setLinked(null);
    setHeld((cur) => ({
      ...cur,
      '': [],
      [deliveryId]: [...(cur[deliveryId] ?? []), ...(cur[''] ?? [])],
    }));
    setSelected(deliveryId);
  };

  if (!kilo || !data) return null;
  // Validated by another device with codes still waiting: they wait for the next delivery, without
  // the lot field of the line that no longer exists.
  const closed = data.deliveries
    .filter((d) => d.delivery.status !== 'open' && (held[d.delivery.id]?.length ?? 0) > 0)
    .map((d) => d.delivery.id);
  if (closed.length > 0) {
    setHeld((cur) => {
      const waiting = closed.flatMap((key) => cur[key] ?? []).map(({ raw }) => ({ raw }));
      const next: Record<string, HeldCode[]> = { ...cur, '': [...(cur[''] ?? []), ...waiting] };
      for (const key of closed) delete next[key];
      return next;
    });
  }
  const info = selected ? data.deliveries.find((d) => d.delivery.id === selected) : undefined;
  if (linked !== null && linked === selected && info?.delivery.status === 'open') setLinked(null);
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
          held={held[info.delivery.id] ?? []}
          onHeld={heldInDelivery}
          onLateScan={onLateScan}
          onLineRemoved={() => setRemovedIn((c) => [...c, info.delivery.id])}
          onValidatedElsewhere={() => setRefused((c) => [...c, info.delivery.id])}
          onClose={() => setSelected(null)}
          onValidated={({ lots, labels, notRemembered: codes }) => {
            setSelected(null);
            onHeld(info.delivery.id, []);
            setNotRemembered(codes);
            setDone(validatedMessage(lots, labels));
          }}
        />
      ) : (
        <DeliveryStart
          kilo={kilo}
          data={data}
          onOpen={open}
          initialDetail={linked}
          held={held[''] ?? NONE}
          onHeld={(codes) => onHeld('', codes)}
          feedback={done}
          onFeedbackDismiss={() => setDone(null)}
        />
      )}
    </Stack>
  );
}
