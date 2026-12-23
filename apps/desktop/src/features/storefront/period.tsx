import { DateTimeField, Grid } from '@kilo/design-system';
import { addDays } from '@kilo/db';
import { t } from '../../i18n';
import { todayParis } from '../../lib/format';
import { parisFields, parisToUtc } from './time';

/** A period typed as Europe/Paris local date-times, `YYYY-MM-DDTHH:mm`. */
export interface PeriodDraft {
  from: string;
  to: string;
}

/** From today 00:00 to `days` days later 23:59 (Paris). */
export function defaultPeriod(days = 30, now: Date = new Date()): PeriodDraft {
  const today = todayParis(now);
  return { from: `${today}T00:00`, to: `${addDays(today, days)}T23:59` };
}

const local = (iso: string): string => {
  const p = parisFields(iso);
  return p.date === '' ? '' : `${p.date}T${p.time}`;
};

export function periodOf(startsAt: string, endsAt: string): PeriodDraft {
  return { from: local(startsAt), to: local(endsAt) };
}

const utc = (v: string): string | null => {
  const [d = '', h = ''] = v.split('T');
  return parisToUtc(d, h);
};

/** UTC bounds of a period, or null when a field is invalid or the end is not after the start. */
export function periodToUtc(p: PeriodDraft): { from: string; to: string } | null {
  const from = utc(p.from);
  const to = utc(p.to);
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
  return (
    <Grid min="size-ticket-w" gap={4}>
      <DateTimeField
        label={t('storefront.period.from')}
        value={value.from}
        onChange={(from) => onChange({ ...value, from })}
      />
      <DateTimeField
        label={t('storefront.period.to')}
        value={value.to}
        error={error}
        onChange={(to) => onChange({ ...value, to })}
      />
    </Grid>
  );
}
