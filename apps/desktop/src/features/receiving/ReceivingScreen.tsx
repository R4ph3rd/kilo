import { Banner, Button, Stack, Text } from '@kilo/design-system';
import { useCallback, useEffect, useState } from 'react';
import { parseSubRoute } from '../../app/router';
import { t } from '../../i18n';
import { useKiloQuery, useServices } from '../../app/services';
import { DeliveryStart } from './DeliveryStart';
import type { HeldCode } from './HeldCodes';
import { nothingLost, type Unrecorded } from './unrecorded';
import { readReceiving, validatedMessage } from './model';
import { Workspace, type NotRemembered } from './Workspace';

const NONE: HeldCode[] = [];
const NOTICES = 'receiving-not-recorded';

export function ReceivingScreen() {
  const { kilo, lookup } = useServices();
  // Kept while the screen lives: scanned lines go without a question.
  const [autoAdded] = useState(() => new Set<string>());
  // Validated elsewhere while something was not recorded: said until dismissed.
  const [lost, setLost] = useState<Record<string, Unrecorded>>({});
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
  const report = useCallback((deliveryId: string, u: Unrecorded) => {
    if (nothingLost(u)) return;
    setLost((cur) => {
      const was = cur[deliveryId] ?? { items: [], codes: [] };
      return {
        ...cur,
        [deliveryId]: {
          items: [...was.items, ...u.items],
          codes: [...was.codes, ...u.codes],
        },
      };
    });
    if (u.codes.length > 0)
      setHeld((cur) => ({ ...cur, '': [...(cur[''] ?? []), ...u.codes.map((raw) => ({ raw }))] }));
  }, []);
  const onRefused = useCallback((u: Unrecorded) => report(selected ?? '', u), [report, selected]);
  const onGone = useCallback(
    (u: Unrecorded) => {
      report(selected ?? '', u);
      setSelected(null);
    },
    [report, selected],
  );
  // The delivery on screen stays until it has said what it could not record.
  const [working, setWorking] = useState<string | null>(null);
  // The waiting codes scroll themselves into view: the notice above them must stay in sight.
  useEffect(() => {
    if (Object.keys(lost).length > 0)
      document.getElementById(NOTICES)?.scrollIntoView?.({ block: 'nearest' });
  }, [lost, selected]);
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
  const isOpen = info?.delivery.status === 'open';
  if (info && isOpen && working !== info.delivery.id) setWorking(info.delivery.id);
  return (
    <Stack gap={4}>
      <Stack gap={4} id={NOTICES}>
        {data.deliveries
          .filter((d) => lost[d.delivery.id] !== undefined)
          .map((d) => (
            <Banner
              key={d.delivery.id}
              tone="warning"
              title={t('receiving.validatedElsewhere.title', {
                number: d.delivery.deliveryNoteNumber,
              })}
              action={
                <Button
                  variant="secondary"
                  onClick={() =>
                    setLost((cur) => {
                      const next = { ...cur };
                      delete next[d.delivery.id];
                      return next;
                    })
                  }
                >
                  {t('common.ok')}
                </Button>
              }
            >
              <LostText lost={lost[d.delivery.id]!} />
            </Banner>
          ))}
      </Stack>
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
      {info && (isOpen || working === info.delivery.id) ? (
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
          onRefused={onRefused}
          onGone={onGone}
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

function LostText({ lost }: { lost: Unrecorded }) {
  if (lost.items.length === 0) return <>{t('receiving.validatedElsewhere.body')}</>;
  return (
    <Stack gap={1}>
      <Text>{t('receiving.validatedElsewhere.lost')}</Text>
      {lost.items.map((item, i) => (
        <Text key={i}>{item}</Text>
      ))}
      {lost.codes.length > 0 && (
        <Text>
          {lost.codes.length > 1
            ? t('receiving.validatedElsewhere.codesKept', { count: lost.codes.length })
            : t('receiving.validatedElsewhere.codeKept')}
        </Text>
      )}
    </Stack>
  );
}
