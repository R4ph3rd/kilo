import { Grid, TextField } from '@kilo/design-system';
import { addDays } from '@kilo/db';
import { t } from '../../i18n';
import { todayParis } from '../../lib/format';
import { parisFields, parisToUtc } from './time';

/** A period typed as Europe/Paris wall-clock dates and times. */
export interface PeriodDraft {
  fromDate: string;
  fromTime: string;
  toDate: string;
  toTime: string;
}

/** From today 00:00 to `days` days later 23:59 (Paris). */
export function defaultPeriod(days = 30, now: Date = new Date()): PeriodDraft {
  const today = todayParis(now);
  return { fromDate: today, fromTime: '00:00', toDate: addDays(today, days), toTime: '23:59' };
}

export function periodOf(startsAt: string, endsAt: string): PeriodDraft {
  const a = parisFields(startsAt);
  const b = parisFields(endsAt);
  return { fromDate: a.date, fromTime: a.time, toDate: b.date, toTime: b.time };
}

/** UTC bounds of a period, or null when a field is invalid or the end is not after the start. */
export function periodToUtc(p: PeriodDraft): { from: string; to: string } | null {
  const from = parisToUtc(p.fromDate, p.fromTime);
  const to = parisToUtc(p.toDate, p.toTime);
  if (from === null || to === null || Date.parse(to) <= Date.parse(from)) return null;
  return { from, to };
}

export function PeriodFields({
  value,
  onChange,
  error,
}: {
  value: PeriodDraft;
  onChange: (next: PeriodDraft) => void;
  error?: string | undefined;
}) {
  const set = (patch: Partial<PeriodDraft>) => onChange({ ...value, ...patch });
  return (
    <Grid min="size-ticket-w" gap={4}>
      <TextField
        label={t('storefront.period.fromDate')}
        type="date"
        value={value.fromDate}
        onChange={(e) => set({ fromDate: e.target.value })}
      />
      <TextField
        label={t('storefront.period.fromTime')}
        type="time"
        value={value.fromTime}
        onChange={(e) => set({ fromTime: e.target.value })}
      />
      <TextField
        label={t('storefront.period.toDate')}
        type="date"
        value={value.toDate}
        error={error}
        onChange={(e) => set({ toDate: e.target.value })}
      />
      <TextField
        label={t('storefront.period.toTime')}
        type="time"
        value={value.toTime}
        onChange={(e) => set({ toTime: e.target.value })}
      />
    </Grid>
  );
}
