// What the chosen files or the history would add up twice, and the choice of the person. Nothing
// is written here: each choice asks for a new dry run.
import { Checkbox, eur, Panel, Select, Stack, Text } from '@kilo/design-system';
import type { SalesImportOptions, SalesImportPlan } from '@kilo/db';
import { t } from '../../i18n';
import { frDate } from '../../lib/format';
import { uniqueLabels } from '../receiving/model';
import { PagedList, sourceLabel } from './common';

type Conflict = SalesImportPlan['fileConflicts'][number];
export type Choose = (patch: SalesImportOptions) => void;

interface Props {
  plan: SalesImportPlan;
  disabled: boolean;
  onChoose: Choose;
}

const names = (plan: SalesImportPlan) => uniqueLabels(plan.files);

/** The choice in force for a day: no file, one file, or all of them. */
const valueOf = (c: Conflict): string =>
  c.counted.length === 0
    ? 'none'
    : c.counted.length === c.files.length
      ? 'all'
      : `one:${c.counted[0]}`;

const filesFor = (c: Conflict, value: string): number[] =>
  value === 'all'
    ? c.files.map((f) => f.file)
    : value === 'none'
      ? []
      : [Number(value.slice('one:'.length))];

function options(c: Conflict, file: string[], scope: 'day' | 'all') {
  return [
    { value: 'none', label: t(`import.sales.overlap.none.${scope}`) },
    ...c.files.map((f) => ({
      value: `one:${f.file}`,
      label: t(`import.sales.overlap.one.${scope}`, { file: file[f.file]! }),
    })),
    { value: 'all', label: t(`import.sales.overlap.all.${scope}`) },
  ];
}

function RepeatedFiles({ plan }: { plan: SalesImportPlan }) {
  const file = names(plan);
  // The days of a repeated file are already explained by the sentence about the file.
  const repeated = new Set(plan.repeatedFiles.map((r) => r.file));
  const identical = plan.fileConflicts.filter(
    (c) => c.kind === 'identical' && c.files.filter((f) => !repeated.has(f.file)).length > 1,
  ).length;
  if (plan.repeatedFiles.length === 0 && identical === 0) return null;
  return (
    <Panel title={t('import.sales.repeated.title')} data-testid="repeated-files">
      <Stack gap={2}>
        {plan.repeatedFiles.map((r) => (
          <Text key={r.file}>
            {t('import.sales.repeated.file', { file: file[r.file]!, sameAs: file[r.sameAs]! })}
          </Text>
        ))}
        {identical > 0 && <Text>{t('import.sales.repeated.days', { count: identical })}</Text>}
      </Stack>
    </Panel>
  );
}

/** One panel for the days that the same files disagree on, with one choice for all of them. */
function Overlap({ days, ...p }: Props & { days: Conflict[] }) {
  const file = names(p.plan);
  const first = days[0]!;
  const common = new Set(days.map(valueOf));
  const choose = (chosen: Conflict[], value: string) =>
    p.onChoose({
      dayFiles: {
        ...p.plan.options.dayFiles,
        ...Object.fromEntries(chosen.map((c) => [c.day, filesFor(c, value)])),
      },
    });
  return (
    <Panel
      title={t('import.sales.overlap.title', {
        files: first.files.map((f) => file[f.file]!).join(', '),
        count: days.length,
      })}
      data-testid="overlap"
    >
      <Stack gap={4}>
        <Text>{t('import.sales.overlap.body')}</Text>
        {days.length > 1 && (
          <Select
            label={t('import.sales.overlap.allDays', { count: days.length })}
            value={common.size === 1 ? [...common][0]! : ''}
            disabled={p.disabled}
            options={[
              ...(common.size === 1 ? [] : [{ value: '', label: t('import.sales.overlap.mixed') }]),
              ...options(first, file, 'all'),
            ]}
            onChange={(e) => e.target.value !== '' && choose(days, e.target.value)}
          />
        )}
        <PagedList
          items={days}
          render={(c) => (
            <Stack key={c.day} gap={1} data-testid="overlap-day">
              <b>{frDate(c.day)}</b>
              {c.files.map((f) => (
                <Text key={f.file}>
                  {t('import.sales.overlap.file', {
                    file: file[f.file]!,
                    count: f.lines,
                    total: eur(f.totalTtcMicros),
                  })}
                </Text>
              ))}
              <Text variant="caption">
                {t('import.sales.overlap.shared', { count: c.sharedArticles })}
              </Text>
              <Select
                label={t('import.sales.overlap.day', { day: frDate(c.day) })}
                value={valueOf(c)}
                disabled={p.disabled}
                options={options(c, file, 'day')}
                onChange={(e) => choose([c], e.target.value)}
              />
            </Stack>
          )}
        />
      </Stack>
    </Panel>
  );
}

/** Days the history holds under another source: left out unless the person adds them. */
function OtherSource({ plan, disabled, onChoose }: Props) {
  const added = new Set(plan.options.addToOtherSourceDays ?? []);
  const replaced = new Set(plan.storedConflicts.filter((c) => c.sameSource).map((c) => c.day));
  const held = plan.storedConflicts.filter((c) => !c.sameSource && !replaced.has(c.day));
  const days = [...new Set(held.map((c) => c.day))];
  if (days.length === 0) return null;
  const set = (chosen: string[], add: boolean) => {
    const next = new Set(added);
    for (const day of chosen) {
      if (add) next.add(day);
      else next.delete(day);
    }
    onChoose({ addToOtherSourceDays: [...next].sort() });
  };
  return (
    <Panel
      title={t('import.sales.otherSource.title', { count: days.length })}
      data-testid="other-source"
    >
      <Stack gap={3}>
        <Text>{t('import.sales.otherSource.body')}</Text>
        {days.length > 1 && (
          <Checkbox
            label={t('import.sales.otherSource.addAll', { count: days.length })}
            checked={days.every((d) => added.has(d))}
            disabled={disabled}
            onChange={(e) => set(days, e.target.checked)}
          />
        )}
        <PagedList
          items={days}
          render={(day) => (
            <Stack key={day} gap={1}>
              {held
                .filter((c) => c.day === day)
                .map((c) => (
                  <Text key={c.source}>
                    {t(`import.sales.otherSource.${c.kind}`, {
                      day: frDate(day),
                      source: sourceLabel(c.source),
                      total: eur(c.storedTotalTtcMicros),
                    })}
                  </Text>
                ))}
              <Checkbox
                label={t('import.sales.otherSource.add', { day: frDate(day) })}
                checked={added.has(day)}
                disabled={disabled}
                onChange={(e) => set([day], e.target.checked)}
              />
            </Stack>
          )}
        />
      </Stack>
    </Panel>
  );
}

/** Changed days of the same source: the new content replaces the old one. */
function Replaced({ plan }: { plan: SalesImportPlan }) {
  const days = plan.days.filter((d) => d.status === 'changed');
  if (days.length === 0) return null;
  return (
    <Panel
      title={t('import.sales.replaced.title', { count: days.length })}
      data-testid="replaced-days"
    >
      <Stack gap={2}>
        <Text>{t('import.sales.replaced.body')}</Text>
        <PagedList
          items={days}
          render={(d) => (
            <Text key={d.day}>
              {t('import.sales.replaced.day', {
                day: frDate(d.day),
                before: eur(
                  plan.storedConflicts.find((c) => c.sameSource && c.day === d.day)
                    ?.storedTotalTtcMicros ?? 0,
                ),
                after: eur(d.totalTtcMicros),
              })}
            </Text>
          )}
        />
      </Stack>
    </Panel>
  );
}

export function SalesChoices(p: Props) {
  const groups = new Map<string, Conflict[]>();
  for (const c of p.plan.fileConflicts) {
    if (c.kind !== 'overlap') continue;
    const key = c.files.map((f) => f.file).join('+');
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  return (
    <>
      <RepeatedFiles plan={p.plan} />
      {[...groups].map(([key, days]) => (
        <Overlap key={key} days={days} {...p} />
      ))}
      <OtherSource {...p} />
      <Replaced plan={p.plan} />
    </>
  );
}
