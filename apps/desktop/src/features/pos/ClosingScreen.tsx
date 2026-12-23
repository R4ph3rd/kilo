import type { ZTotals } from '@kilo/core';
import {
  ActionFeedback,
  Banner,
  Button,
  DataTable,
  Dialog,
  Grid,
  Numpad,
  Panel,
  Stack,
  TextField,
  centsToMicros,
  clampInput,
  eur,
  microsToCents,
  parseCents,
  type BannerTone,
} from '@kilo/design-system';
import { businessDayAt, dayKey, KiloError, parisDay } from '@kilo/db';
import { useEffect, useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { frDate, inputToMicros } from '../../lib/format';
import { fmtBps } from './model';
import { TillLocked } from './TillLocked';

/** From this absolute gap the banner is danger instead of warning: 5,00 € in micro-euros. */
const GAP_DANGER_MICROS = 5_000_000;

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
  const [entry, setEntry] = useState('');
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
  // The gap is computed from the displayed (cent-rounded) amounts: equal amounts never show a gap.
  const gapCents = microsToCents(countedShown) - microsToCents(show.cashExpectedMicros);
  const severe = Math.abs(gapCents) >= microsToCents(GAP_DANGER_MICROS);
  const tone: BannerTone = gapCents === 0 ? 'success' : severe ? 'danger' : 'warning';
  const gapTitle =
    gapCents === 0
      ? t('pos.z.gap.none')
      : t(severe ? 'pos.z.gap.severe' : 'pos.z.gap.some', { gap: eur(centsToMicros(gapCents)) });
  const vatTax = show.byVat.reduce((n, v) => n + microsToCents(v.vatMicros), 0);
  const vatBase = show.byVat.reduce((n, v) => n + microsToCents(v.baseHtMicros), 0);
  const close = async () => {
    try {
      const r = await kilo.closeDay(counted, floatMicros, data.day);
      setConfirming(false);
      setError(null);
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
      <Panel title={t('pos.z.title', { day: frDate(data.closed ? data.closed.day : data.day) })}>
        <Stack gap={4}>
          <Grid min="size-ticket-w" gap={8}>
            <Stack gap={4}>
              <DataTable
                caption={t('pos.z.payments')}
                columns={[
                  { key: 'k', label: t('pos.z.col.method') },
                  { key: 'v', label: t('pos.z.col.amount'), num: true },
                ]}
                rows={[
                  ...lines.map(([k, v]) => ({ k, v: eur(v) })),
                  {
                    k: t('pos.z.tickets', { count: show.salesCount }),
                    v: eur(centsToMicros(lines.reduce((n, l) => n + microsToCents(l[1]), 0))),
                  },
                ]}
              />
              {show.byVat.length > 0 && (
                <DataTable
                  caption={t('pos.z.vat')}
                  columns={[
                    { key: 'rate', label: t('pos.z.col.rate') },
                    { key: 'base', label: t('pos.z.col.base'), num: true },
                    { key: 'tax', label: t('pos.z.col.tax'), num: true },
                  ]}
                  rows={[
                    ...show.byVat.map((v) => ({
                      rate: fmtBps(v.vatBps),
                      base: eur(v.baseHtMicros),
                      tax: eur(v.vatMicros),
                    })),
                    {
                      rate: t('pos.z.total'),
                      base: eur(centsToMicros(vatBase)),
                      tax: eur(centsToMicros(vatTax)),
                    },
                  ]}
                />
              )}
              <DataTable
                caption={t('pos.z.cash')}
                columns={[
                  { key: 'k', label: t('pos.z.col.cash') },
                  { key: 'v', label: t('pos.z.col.amount'), num: true },
                ]}
                rows={[
                  { k: t('pos.z.expected'), v: eur(show.cashExpectedMicros) },
                  { k: t('pos.z.counted'), v: eur(countedShown) },
                ]}
              />
            </Stack>
            {editable && (
              <Numpad
                label={t('pos.z.counted')}
                value={entry}
                onChange={(v) => {
                  const bounded = clampInput(v);
                  setEntry(bounded);
                  setCounted(centsToMicros(parseCents(bounded)));
                }}
              />
            )}
          </Grid>
          <Banner tone={tone} title={gapTitle}>
            {gapCents !== 0 && (gapCents < 0 ? t('pos.z.gap.short') : t('pos.z.gap.over'))}
          </Banner>
          {editable && (
            <Button size="lg" block icon="lock" onClick={() => setConfirming(true)}>
              {t('pos.z.closeDay')}
            </Button>
          )}
        </Stack>
      </Panel>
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
