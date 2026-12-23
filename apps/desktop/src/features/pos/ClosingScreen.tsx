import type { ZTotals } from '@kilo/core';
import { ActionFeedback, Banner, DayClose, Dialog, Stack, TextField } from '@kilo/design-system';
import { businessDayAt, dayKey, KiloError, parisDay } from '@kilo/db';
import { useEffect, useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { frDate, inputToMicros } from '../../lib/format';
import { fmtBps } from './model';
import { TillLocked } from './TillLocked';

/** How often the open screen checks whether the Paris date moved on (no busy loop). */
const DAY_CHECK_MS = 30_000;

interface ClosingData {
  day: string;
  /** True when the proposed day is earlier than the current business day (a forgotten Z). */
  late: boolean;
  /** True when the proposed day has not started on the Paris calendar: its Z is not due yet. */
  future: boolean;
  preview: ZTotals;
  /** Last Z of this device, when its day is already today or later. */
  closed: { day: string; z: ZTotals; counted: number } | null;
}

export function ClosingScreen() {
  const { kilo, store, now, tillLocked } = useServices();
  const device = store?.deviceId ?? 'local';
  const [float, setFloat] = useState('');
  const [counted, setCounted] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; key: number } | null>(null);
  const floatMicros = inputToMicros(float);
  // The Paris date drives the late and future flags: follow it while the screen stays open.
  const [today, setToday] = useState(() => parisDay(now()));
  useEffect(() => {
    const check = () => setToday(parisDay(now()));
    check();
    const timer = setInterval(check, DAY_CHECK_MS);
    return () => clearInterval(timer);
  }, [now]);
  const data = useKiloQuery<ClosingData>(
    async (k) => {
      const s = await k.state();
      const iso = now();
      const current = businessDayAt(s, device, iso);
      // The oldest unclosed day with activity: a forgotten Z is proposed before today's.
      const day = await k.queries.oldestUnclosedDay();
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
        late: day < current,
        future: day > parisDay(iso),
        preview,
        closed:
          rec && z && last && active === 0
            ? { day: last, z, counted: rec.payload.countedCashMicros as number }
            : null,
      };
    },
    [floatMicros, device, today],
  );
  if (tillLocked) return <TillLocked />;
  if (!kilo || !data) return null;

  const show = data.closed ? data.closed.z : data.preview;
  const lines: [string, number][] = show.byMethod
    .filter((m) => m.method !== 'voucher')
    .map((m) => [t(`pos.method.${m.method}`), m.netMicros]);
  const editable = !data.closed && !data.future;
  const countedShown = data.closed ? data.closed.counted : counted;
  // DayClose owns the figures, the gap rule and the banner. Placeholders stay for it to fill.
  const labels = {
    title: t('pos.z.title', { day: '{date}' }),
    payments: t('pos.z.payments'),
    method: t('pos.z.col.method'),
    amount: t('pos.z.col.amount'),
    // French plural: 0 and 1 are singular, hence two keys.
    tickets: t(show.salesCount < 2 ? 'pos.z.tickets.one' : 'pos.z.tickets', {
      count: show.salesCount,
    }),
    vat: t('pos.z.vat'),
    rate: t('pos.z.col.rate'),
    base: t('pos.z.col.base'),
    tax: t('pos.z.col.tax'),
    total: t('pos.z.total'),
    cash: t('pos.z.cash'),
    cashColumn: t('pos.z.col.cash'),
    expected: t('pos.z.expected'),
    counted: t('pos.z.counted'),
    gapNone: t('pos.z.gap.none'),
    gapSome: t('pos.z.gap.some', { gap: '{gap}' }),
    gapSevere: t('pos.z.gap.severe', { gap: '{gap}' }),
    gapShort: t('pos.z.gap.short'),
    gapOver: t('pos.z.gap.over'),
    close: t('pos.z.closeDay'),
  };
  const close = async () => {
    try {
      const r = await kilo.closeDay(counted, floatMicros, data.day);
      setConfirming(false);
      setError(null);
      // Each day's Z starts with nothing counted.
      setCounted(0);
      setFeedback({ message: t('pos.z.done', { day: frDate(r.day) }), key: Date.now() });
    } catch (e) {
      setConfirming(false);
      // The backend's own message, except for its generic input error: that one means a future
      // day only when the day really is in the future.
      setError(
        e instanceof KiloError && e.code === 'invalid_input'
          ? data.future
            ? t('pos.z.err.future')
            : t('pos.z.err.input')
          : errorMessage(e),
      );
    }
  };
  return (
    <Stack gap={4}>
      {error && <Banner tone="danger" title={error} />}
      {data.future && <Banner tone="info" title={t('pos.z.next', { day: frDate(data.day) })} />}
      {data.late && !data.closed && (
        <Banner tone="warning" title={t('pos.z.unclosed', { day: frDate(data.day) })}>
          {t('pos.z.unclosed.body')}
        </Banner>
      )}
      {data.closed ? (
        <Banner tone="success" title={t('pos.z.closed', { day: frDate(data.closed.day) })} />
      ) : data.future ? null : (
        <TextField
          label={t('pos.z.float')}
          suffix="€"
          inputMode="decimal"
          value={float}
          onChange={(e) => setFloat(e.target.value)}
        />
      )}
      <DayClose
        key={data.closed ? `closed-${data.closed.day}` : data.day}
        layout="split"
        labels={labels}
        date={frDate(data.closed ? data.closed.day : data.day)}
        sales={show.salesCount}
        lines={lines}
        vat={show.byVat.map((v) => ({
          rate: fmtBps(v.vatBps),
          base: v.baseHtMicros,
          tax: v.vatMicros,
        }))}
        expected={show.cashExpectedMicros}
        counted={countedShown}
        onCountedChange={editable ? setCounted : undefined}
        onClose={editable ? () => setConfirming(true) : undefined}
      />
      <ActionFeedback
        message={feedback?.message}
        triggerKey={feedback?.key}
        onDismiss={() => setFeedback(null)}
        data-testid="closing-feedback"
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
