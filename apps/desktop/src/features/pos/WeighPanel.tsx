import { priceLine, type ScaleReader } from '@kilo/core';
import {
  Banner,
  Button,
  Inline,
  Panel,
  ScaleReadout,
  Stack,
  TarePicker,
  TextField,
  formatGrams,
} from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import { parseMilli } from '../../lib/format';
import type { PosContainer } from './model';
import { useScale } from './useScale';

export interface WeighAdd {
  grossGrams: number;
  containerId?: string;
  tareGrams?: number;
}

const NONE = 'none';

/** Weight and bulk modes: the scale reading is shown and recorded exactly as read. */
export function WeighPanel({
  name,
  pricePerKg,
  vatBps,
  scale,
  containers,
  onAdd,
  onClose,
}: {
  name: string;
  pricePerKg: number;
  vatBps: number;
  scale: ScaleReader;
  containers: PosContainer[];
  onAdd: (w: WeighAdd) => void;
  onClose: () => void;
}) {
  const { reading, latest } = useScale(scale);
  const [container, setContainer] = useState(NONE);
  const [typed, setTyped] = useState('');
  const typedGrams = typed.trim() === '' ? null : parseMilli(typed);
  const containerTare = containers.find((c) => c.id === container)?.tareGrams ?? 0;
  const tare = typedGrams ?? containerTare;
  const disconnected = scale.status === 'disconnected';
  const state = disconnected ? 'disconnected' : reading?.stable ? 'stable' : 'settling';
  const gross = reading?.grams ?? 0;
  const valid = state === 'stable' && gross > 0 && tare <= gross;
  let total: number | undefined;
  if (valid) {
    const r = priceLine({
      kind: 'weight',
      productId: 'preview',
      grossGrams: gross,
      tareGrams: tare,
      pricePerKgMicros: pricePerKg,
      vatBps,
    });
    if (r.ok) total = r.value.totalMicros;
  }
  const add = () => {
    const r = latest.current;
    if (!r || !r.stable || r.grams <= 0 || disconnected || tare > r.grams) return;
    onAdd({
      grossGrams: r.grams,
      ...(typedGrams !== null
        ? { tareGrams: typedGrams }
        : container !== NONE
          ? { containerId: container }
          : {}),
    });
  };
  return (
    <Panel title={t('pos.weigh.title', { name })} raised data-testid="weigh-panel">
      <Stack gap={4}>
        <ScaleReadout
          product={name}
          grams={gross}
          tareGrams={tare}
          pricePerKg={pricePerKg}
          {...(total !== undefined ? { total } : {})}
          state={state}
          onAdd={add}
        />
        {tare > gross && gross > 0 && <Banner tone="warning" title={t('pos.weigh.tareTooHigh')} />}
        <TarePicker
          containers={[
            { id: NONE, label: t('pos.weigh.noContainer'), tare: t('pos.weigh.noTare') },
            ...containers.map((c) => ({
              id: c.id,
              label: c.label,
              tare: t('pos.weigh.tareValue', { value: formatGrams(c.tareGrams) }),
            })),
          ]}
          value={container}
          onChange={(id) => {
            setContainer(id);
            setTyped('');
          }}
        />
        <TextField
          label={t('pos.weigh.typedTare')}
          suffix="kg"
          inputMode="decimal"
          value={typed}
          error={
            typed.trim() !== '' && typedGrams === null ? t('pos.weigh.typedTare.err') : undefined
          }
          onChange={(e) => setTyped(e.target.value)}
        />
        <Inline justify="end">
          <Button variant="ghost" onClick={onClose}>
            {t('pos.weigh.close')}
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}
