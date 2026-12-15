import type { ZTotals } from '@kilo/core';
import { Banner, DayClose, Dialog, Stack, TextField, Toast } from '@kilo/design-system';
import { businessDayAt, dayKey } from '@kilo/db';
import { useEffect, useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { frDate, inputToMicros } from '../../lib/format';
import { fmtBps } from './model';

const TOAST_MS = 4000;

interface ClosingData {
  day: string;
  preview: ZTotals;
  /** Last Z of this device, when its day is already today or later. */
  closed: { day: string; z: ZTotals; counted: number } | null;
}

export function ClosingScreen() {
  const { kilo, store, now } = useServices();
  const device = store?.deviceId ?? 'local';
  const [float, setFloat] = useState('');
  const [counted, setCounted] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const floatMicros = inputToMicros(float);
  const data = useKiloQuery<ClosingData>(
    async (k) => {
      const s = await k.state();
      const iso = now();
      const day = businessDayAt(s, device, iso);
      const last = s.lastClosedDay.get(device);
      const rec = last ? s.closures.get(dayKey(device, last)) : undefined;
      const active =
        (s.salesByDay.get(dayKey(device, day))?.length ?? 0) +
        (s.refundsByDay.get(dayKey(device, day))?.length ?? 0) +
        (s.abandonedByDay.get(dayKey(device, day))?.length ?? 0);
      const preview = await k.queries.zPreview(day, floatMicros);
      const z = rec?.payload.z as ZTotals | undefined;
      return {
        day,
        preview,
        closed:
          rec && z && last && active === 0
            ? { day: last, z, counted: rec.payload.countedCashMicros as number }
            : null,
      };
    },
    [floatMicros, device],
  );
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  if (!kilo || !data) return null;

  const show = data.closed ? data.closed.z : data.preview;
  const lines: [string, number][] = show.byMethod
    .filter((m) => m.method !== 'voucher')
    .map((m) => [t(`pos.method.${m.method}`), m.netMicros]);
  const close = async () => {
    try {
      const r = await kilo.closeDay(counted, floatMicros, data.day);
      setConfirming(false);
      setError(null);
      setToast(t('pos.z.done', { day: frDate(r.day) }));
    } catch (e) {
      setConfirming(false);
      setError(errorMessage(e));
    }
  };
  return (
    <Stack gap={4}>
      {toast && <Toast>{toast}</Toast>}
      {error && <Banner tone="danger" title={error} />}
      {data.closed ? (
        <Banner tone="success" title={t('pos.z.closed', { day: frDate(data.closed.day) })} />
      ) : (
        <TextField
          label={t('pos.z.float')}
          suffix="€"
          inputMode="decimal"
          value={float}
          onChange={(e) => setFloat(e.target.value)}
        />
      )}
      <DayClose
        date={frDate(data.closed ? data.closed.day : data.day)}
        sales={show.salesCount}
        lines={lines}
        vat={show.byVat.map((v) => ({
          rate: fmtBps(v.vatBps),
          base: v.baseHtMicros,
          tax: v.vatMicros,
        }))}
        expected={show.cashExpectedMicros}
        counted={data.closed ? data.closed.counted : counted}
        {...(data.closed
          ? {}
          : {
              onCountedChange: (m: number) => setCounted(m),
              onClose: () => setConfirming(true),
            })}
      />
      {confirming && (
        <Dialog
          danger
          title={t('pos.z.confirm.title')}
          confirmLabel={t('pos.z.confirm')}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void close()}
        >
          {t('pos.z.confirm.body', { day: frDate(data.day) })}
        </Dialog>
      )}
    </Stack>
  );
}
