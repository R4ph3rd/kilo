import { SimulatedScale } from '@kilo/db';
import type { ScaleReader } from '@kilo/core';
import { grams } from '@kilo/core';
import { Panel, Stack, TextField, Toggle } from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';

export function simulatorEnabled(): boolean {
  return (
    import.meta.env.DEV ||
    (typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('sim') === '1')
  );
}

/** Dev and e2e only: sets the simulated weight and its stability. */
export function ScaleSimulator({ scale, onChange }: { scale: ScaleReader; onChange: () => void }) {
  const [text, setText] = useState('');
  const [stable, setStable] = useState(false);
  const [off, setOff] = useState(false);
  if (!(scale instanceof SimulatedScale) || !simulatorEnabled()) return null;
  return (
    <Panel title={t('pos.sim.title')} tone="sunken" data-testid="scale-simulator">
      <Stack gap={3}>
        <TextField
          label={t('pos.sim.weight')}
          inputMode="numeric"
          value={text}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '');
            setText(v);
            if (v !== '') scale.setWeight(grams(Number(v)));
          }}
        />
        <Toggle
          label={t('pos.sim.stable')}
          checked={stable}
          onChange={(v) => {
            setStable(v);
            if (v) scale.settle();
            else scale.unsettle();
          }}
        />
        <Toggle
          label={t('pos.sim.disconnected')}
          checked={off}
          onChange={(v) => {
            setOff(v);
            scale.setStatus(v ? 'disconnected' : 'connected');
            onChange();
          }}
        />
      </Stack>
    </Panel>
  );
}
