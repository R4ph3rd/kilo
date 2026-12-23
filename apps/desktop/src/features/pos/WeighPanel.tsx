import { priceLine, type ScaleReader } from '@kilo/core';
import {
  Banner,
  Button,
  Inline,
  Panel,
  ScaleReadout,
  Stack,
  TARE_BAG_KRAFT,
  TARE_BAG_PLASTIC,
  TarePicker,
  TextField,
  formatGrams,
} from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import { parseMilli } from '../../lib/format';
import type { PosContainer } from './model';
import { useScale } from './useScale';
import { Provisional } from '../Provisional';

export interface WeighAdd {
  grossGrams: number;
  /** Weight typed by hand (trial store only): never a scale reading. */
  manual?: boolean;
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
  trial = false,
  bags,
}: {
  name: string;
  pricePerKg: number;
  vatBps: number;
  scale: ScaleReader;
  containers: PosContainer[];
  onAdd: (w: WeighAdd) => void;
  onClose: () => void;
  /** Trial store: a weight may be typed by hand (double-click or the button). */
  trial?: boolean;
  /** Bag tares in integer grams (Gestion). Absent: no bag option. */
  bags?: { kraftGrams: number; plasticGrams: number };
}) {
  const { reading, latest } = useScale(scale);
  const [container, setContainer] = useState(NONE);
  const [typed, setTyped] = useState('');
  const typedGrams = typed.trim() === '' ? null : parseMilli(typed);
  // Bags are not containers: their grams travel as `tareGrams`, never as a container id.
  const bagGrams =
    container === TARE_BAG_KRAFT
      ? (bags?.kraftGrams ?? 0)
      : container === TARE_BAG_PLASTIC
        ? (bags?.plasticGrams ?? 0)
        : null;
  const containerTare = bagGrams ?? containers.find((c) => c.id === container)?.tareGrams ?? 0;
  const tareFields = (): { tareGrams?: number; containerId?: string } =>
    typedGrams !== null
      ? { tareGrams: typedGrams }
      : bagGrams !== null
        ? { tareGrams: bagGrams }
        : container !== NONE
          ? { containerId: container }
          : {};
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
  // Typed weight (trial store only). The scale reading itself is never modified (invariant 4).
  const [manualOpen, setManualOpen] = useState(false);
  const [manualText, setManualText] = useState('');
  const manualGrams = manualText.trim() === '' ? null : parseMilli(manualText);
  const manualValid = manualGrams !== null && manualGrams > 0 && tare <= manualGrams;
  const openManual = () => {
    if (trial) setManualOpen(true);
  };
  const addManual = () => {
    if (!manualValid || manualGrams === null) return;
    onAdd({
      grossGrams: manualGrams,
      manual: true,
      ...tareFields(),
    });
  };
  const add = () => {
    const r = latest.current;
    if (!r || !r.stable || r.grams <= 0 || disconnected || tare > r.grams) return;
    onAdd({
      grossGrams: r.grams,
      ...tareFields(),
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
          {...(trial
            ? {
                onWeightDoubleClick: openManual,
                onManualEntry: openManual,
                manualEntryLabel: t('pos.weigh.manual.open'),
              }
            : {})}
          data-testid="weight-readout"
        />
        {trial && manualOpen && (
          <Panel title={t('pos.weigh.manual.title')} tone="sunken" data-testid="manual-weight">
            <Stack gap={3}>
              <TextField
                label={t('pos.weigh.manual.field')}
                suffix="kg"
                inputMode="decimal"
                autoFocus
                value={manualText}
                error={
                  manualText.trim() !== '' && manualGrams === null
                    ? t('pos.weigh.manual.err')
                    : undefined
                }
                onChange={(e) => setManualText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addManual();
                }}
              />
              <Provisional id="m72" compact />
              <Inline>
                <Button variant="pay" disabled={!manualValid} onClick={addManual}>
                  {t('pos.weigh.manual.add')}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setManualOpen(false);
                    setManualText('');
                  }}
                >
                  {t('pos.weigh.manual.cancel')}
                </Button>
              </Inline>
            </Stack>
          </Panel>
        )}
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
          {...(bags ? { bags } : {})}
          labels={{
            kraft: t('pos.weigh.bagKraft'),
            plastic: t('pos.weigh.bagPlastic'),
            tareOf: (g) => t('pos.weigh.bagTare', { grams: String(g) }),
          }}
          typedTare={{
            label: t('pos.weigh.typedTare'),
            value: typed,
            onChange: setTyped,
            suffix: 'kg',
            ...(typed.trim() !== '' && typedGrams === null
              ? { error: t('pos.weigh.typedTare.err') }
              : {}),
          }}
          onChange={(id) => {
            setContainer(id);
            setTyped('');
          }}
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
