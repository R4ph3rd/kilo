// Sales history of the former till. FISCAL: these are statistics, never Kilo tickets; this screen
// only calls the sales import commands, which touch no ticket, closure or stock.
import {
  Banner,
  Button,
  Checkbox,
  DataTable,
  Dialog,
  eur,
  Grid,
  Inline,
  KeyValueList,
  Panel,
  ProgressBar,
  Stack,
  StepIndicator,
  Text,
} from '@kilo/design-system';
import type { SalesImportInput, SalesRow } from '@kilo/core';
import {
  KiloError,
  type ApplySalesImportResult,
  type SalesImportOptions,
  type SalesImportPlan,
} from '@kilo/db';
import { useState } from 'react';
import { Provisional } from '../Provisional';
import { useWriteLock } from '../../lib/useWriteLock';
import { holdAppBusy } from '../../app/busy';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { fmtQty, frDate, microsToInput } from '../../lib/format';
import {
  CsvPicker,
  FileErrorBanner,
  PagedTable,
  SourceSelect,
  TicketOpenBanner,
  useOpenTicket,
  useParser,
} from './common';
import { downloadCsv } from './export';
import { initialMapping, missingGroups, rememberMapping } from './mapping';
import { MappingPanel } from './MappingPanel';
import type { FileSummary, Mapping } from './parser';
import { issueText } from './report';
import { frMonth } from './months';
import { SalesChoices } from './SalesChoices';
import { SwallowedRows } from './SwallowedRows';

type Step = 'files' | 'mapping' | 'report' | 'result';
const STEPS = ['files', 'mapping', 'report', 'import', 'result'] as const;
const STATUSES = [
  'new',
  'changed',
  'unchanged',
  'excluded_kilo',
  'file_overlap',
  'other_source',
  'future_day',
  'too_many_rows',
] as const;

/** Files with the same columns share one column choice. */
const signature = (f: FileSummary) => JSON.stringify(f.headers);
const paint = () => new Promise((resolve) => setTimeout(resolve, 0));

const unmatchedCode = (u: SalesImportPlan['unmatched'][number]) =>
  u.externalId ?? u.gtin ?? u.itemCode ?? '';

/** Unmatched articles and rejected lines, for the person to check against the former reports. */
function exportRows(plan: SalesImportPlan): string[][] {
  return [
    [
      t('import.col.status'),
      t('import.col.file'),
      t('import.col.line'),
      t('import.col.label'),
      t('import.col.code'),
      t('import.col.amount'),
      t('import.col.issues'),
    ],
    ...plan.unmatched.map((u) => [
      t('import.sales.unmatched.status'),
      '',
      '',
      u.label,
      unmatchedCode(u),
      microsToInput(u.totalTtcMicros),
      '',
    ]),
    ...plan.rejected.map((r) => [
      t('import.action.rejected'),
      r.file,
      String(r.line),
      '',
      '',
      r.totalTtcMicros === null ? '' : microsToInput(r.totalTtcMicros),
      r.issues.map(issueText).join(' · '),
    ]),
  ];
}

export function SalesWizard({
  onClose,
  onCatalogue,
  onHistory,
}: {
  onClose: () => void;
  onCatalogue: () => void;
  onHistory: () => void;
}) {
  const { kilo } = useServices();
  const parser = useParser();
  const ticket = useOpenTicket();
  const [step, setStep] = useState<Step>('files');
  const [source, setSource] = useState('geskopro');
  const [files, setFiles] = useState<FileSummary[]>([]);
  const [refused, setRefused] = useState<FileSummary[]>([]);
  const [mappings, setMappings] = useState<Record<string, { mapping: Mapping; reused: boolean }>>(
    {},
  );
  const [input, setInput] = useState<SalesImportInput | null>(null);
  const [plan, setPlan] = useState<SalesImportPlan | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reading, setReading] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ApplySalesImportResult | null>(null);
  // One launch at a time, from the first tap: the ticket is read before the dialog shows.
  const lock = useWriteLock();
  const applying = lock.locked.size > 0;
  if (!kilo) return null;

  const groups = [...new Map(files.map((f) => [signature(f), f])).values()];
  const mappingReady = groups.every(
    (f) => missingGroups('sales', mappings[signature(f)]?.mapping ?? {}).length === 0,
  );

  const run = async (label: string, work: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await paint();
      await work();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const choose = async (chosen: File[]) => {
    setError(null);
    setRefused([]);
    setReading({ done: 0, total: chosen.length });
    try {
      for (const [i, file] of chosen.entries()) {
        const summary = await parser.read(file, 'sales');
        if (summary.error) setRefused((r) => [...r, summary]);
        else setFiles((f) => [...f, summary]);
        setReading({ done: i + 1, total: chosen.length });
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setReading(null);
    }
  };

  const toMapping = () => {
    setMappings(
      Object.fromEntries(
        groups.map((f) => [
          signature(f),
          initialMapping(source, 'sales', f.headers, f.hiddenColumns, f.suggested),
        ]),
      ),
    );
    setStep('mapping');
  };

  const simulate = () =>
    void run('plan', async () => {
      const sales: SalesRow[] = [];
      for (const file of files) {
        const { mapping } = mappings[signature(file)]!;
        rememberMapping(source, 'sales', file.headers, mapping);
        for (const row of await parser.build<SalesRow>(file, 'sales', mapping)) sales.push(row);
      }
      await paint();
      const next = { source, sales };
      setStale(false);
      setInput(next);
      setPlan(await kilo.planSalesImport(next));
      setStep('report');
    });

  // Each choice is a new dry run that keeps all the choices made before it.
  const choosePlan = (patch: SalesImportOptions) => {
    if (!input || !plan) return;
    void run('plan', async () => {
      setPlan(await kilo.planSalesImport(input, { ...plan.options, ...patch }));
    });
  };

  const includeDay = (day: string, included: boolean) => {
    const days = new Set(plan?.options.includeKiloDays ?? []);
    if (included) days.add(day);
    else days.delete(day);
    choosePlan({ includeKiloDays: [...days] });
  };

  const apply = async () => {
    if (!plan || !input || (await ticket.check())) return;
    setError(null);
    setStale(false);
    const release = holdAppBusy();
    try {
      setProgress({ done: 0, total: 1 });
      setResult(await kilo.applySalesImport(plan, { onProgress: setProgress }));
      setStep('result');
    } catch (e) {
      const isStale = e instanceof KiloError && e.code === 'stale_plan';
      if (isStale) setStale(true);
      else setError(t('import.apply.failed', { reason: errorMessage(e) }));
      await kilo
        .planSalesImport(input, plan.options)
        .then(setPlan)
        .catch(() => undefined);
    } finally {
      setProgress(null);
      release();
    }
  };

  const toWrite = plan ? plan.counts.new + plan.counts.changed : 0;
  const current = step === 'result' ? STEPS.length - 1 : progress ? 3 : STEPS.indexOf(step);
  const included = new Set(plan?.options.includeKiloDays ?? []);
  const leftOut = plan
    ? plan.days.length - plan.counts.new - plan.counts.changed - plan.counts.unchanged
    : 0;
  const keptTotal = plan?.months.reduce((n, m) => n + m.keptTotalTtcMicros, 0) ?? 0;

  return (
    <Stack gap={5} data-testid="sales-wizard">
      <h2 className="title">{t('import.sales.title')}</h2>
      <StepIndicator steps={STEPS.map((s) => t(`import.sales.step.${s}`))} current={current} />
      {ticket.open && <TicketOpenBanner />}
      <Provisional id="m1010" compact />
      {error && <Banner tone="danger" title={error} />}
      {busy && <ProgressBar label={t(`import.busy.${busy}`)} />}
      {reading && (
        <ProgressBar
          label={t('import.busy.files')}
          value={reading.done}
          max={reading.total}
          showValue
        />
      )}

      {step === 'files' && (
        <Stack gap={4}>
          <Banner
            tone="info"
            title={t('import.sales.catalogueFirst.title')}
            action={
              <Button variant="secondary" onClick={onCatalogue}>
                {t('import.catalogue.open')}
              </Button>
            }
          >
            {t('import.sales.catalogueFirst.body')}
          </Banner>
          <Banner tone="warning" title={t('import.sales.device.title')}>
            {t('import.sales.device.body')}
          </Banner>
          <Banner tone="warning" title={t('import.before.title')}>
            {t('import.before.body')}
          </Banner>
          <SourceSelect value={source} onChange={setSource} />
          <CsvPicker
            label={t('import.files.sales')}
            hint={t('import.sales.files.hint')}
            multiple
            busy={!!reading}
            onFiles={(f) => void choose(f)}
          />
          {refused.map((f) => (
            <FileErrorBanner key={f.id} file={f} />
          ))}
          {files.map((f) => (
            <Inline key={f.id} gap={3} align="center">
              <Text as="span">{t('import.files.chosen', { name: f.name, count: f.rowCount })}</Text>
              <Button
                variant="ghost"
                icon="x"
                onClick={() => {
                  parser.drop(f.id);
                  setFiles((all) => all.filter((x) => x.id !== f.id));
                }}
              >
                {t('import.files.remove', { name: f.name })}
              </Button>
            </Inline>
          ))}
          <Inline gap={3} justify="between">
            <Button variant="secondary" onClick={onClose}>
              {t('import.quit')}
            </Button>
            <Button
              variant="primary"
              size="lg"
              disabled={files.length === 0 || ticket.open || !!reading}
              onClick={toMapping}
            >
              {t('import.next')}
            </Button>
          </Inline>
        </Stack>
      )}

      {step === 'mapping' && (
        <Stack gap={4}>
          <Text>{t('import.mapping.intro')}</Text>
          {groups.map((f) => {
            const key = signature(f);
            const names = files.filter((x) => signature(x) === key).map((x) => x.name);
            return (
              <MappingPanel
                key={key}
                target="sales"
                file={f}
                title={t('import.mapping.title', {
                  kind: t('import.files.sales'),
                  name: names.join(', '),
                })}
                mapping={mappings[key]?.mapping ?? {}}
                reused={mappings[key]?.reused ?? false}
                onChange={(mapping) =>
                  setMappings((m) => ({ ...m, [key]: { mapping, reused: false } }))
                }
              />
            );
          })}
          <Inline gap={3} justify="between">
            <Button variant="secondary" onClick={() => setStep('files')}>
              {t('import.back')}
            </Button>
            <Button
              variant="primary"
              size="lg"
              disabled={!mappingReady || !!busy}
              onClick={simulate}
            >
              {t('import.preview.simulate')}
            </Button>
          </Inline>
        </Stack>
      )}

      {step === 'report' && plan && (
        <Stack gap={4}>
          <Banner tone="info" title={t('import.report.nothingWritten')} />
          {stale && (
            <Banner tone="warning" title={t('import.stale.title')}>
              {t('import.stale.body')}
            </Banner>
          )}
          <Panel title={t('import.sales.summary')}>
            <KeyValueList
              items={[
                {
                  key: 'period',
                  label: t('import.sales.period'),
                  value: plan.period
                    ? t('import.sales.period.range', {
                        from: frDate(plan.period.from),
                        to: frDate(plan.period.to),
                      })
                    : t('import.sales.period.none'),
                },
                {
                  key: 'total',
                  label: t('import.sales.total'),
                  value: eur(plan.totalTtcMicros),
                  emphasis: true,
                },
                {
                  key: 'kept',
                  label: t('import.sales.keptTotal'),
                  value: eur(keptTotal),
                  emphasis: true,
                },
                { key: 'write', label: t('import.sales.toWrite'), value: String(toWrite) },
                { key: 'leftOut', label: t('import.sales.leftOut'), value: String(leftOut) },
                {
                  key: 'unmatched',
                  label: t('import.sales.unmatched.count'),
                  value: String(plan.unmatched.length),
                },
              ]}
            />
          </Panel>

          <SwallowedRows items={plan.swallowedRows} />
          <SalesChoices plan={plan} disabled={!!busy || applying} onChoose={choosePlan} />

          <Panel title={t('import.sales.days')}>
            <KeyValueList
              items={STATUSES.filter((s) => plan.counts[s] > 0).map((s) => ({
                key: s,
                label: t(`import.sales.status.${s}`),
                value: String(plan.counts[s]),
              }))}
            />
          </Panel>

          <Panel title={t('import.sales.months')}>
            <DataTable
              columns={[
                { key: 'month', label: t('import.col.month') },
                { key: 'days', label: t('import.col.days'), num: true },
                { key: 'file', label: t('import.sales.fileTotal'), num: true },
                { key: 'kept', label: t('import.sales.keptTotal'), num: true },
              ]}
              rows={plan.months.map((m) => ({
                month: frMonth(m.month),
                days: m.days,
                file: eur(m.fileTotalTtcMicros),
                kept: eur(m.keptTotalTtcMicros),
              }))}
            />
          </Panel>

          {plan.kiloDays.length > 0 && (
            <Panel title={t('import.sales.kiloDays.title')} data-testid="kilo-days">
              <Text>{t('import.sales.kiloDays.body')}</Text>
              <Grid min="size-tile-w" gap={2}>
                {plan.kiloDays.map((day) => (
                  <Checkbox
                    key={day}
                    label={t('import.sales.kiloDays.include', { day: frDate(day) })}
                    checked={included.has(day)}
                    disabled={!!busy}
                    onChange={(e) => includeDay(day, e.target.checked)}
                  />
                ))}
              </Grid>
            </Panel>
          )}

          {plan.unmatched.length > 0 && (
            <Panel
              title={t('import.sales.unmatched.title', { count: plan.unmatched.length })}
              data-testid="unmatched"
            >
              <Text>{t('import.sales.unmatched.body')}</Text>
              <PagedTable
                columns={[
                  { key: 'label', label: t('import.col.label') },
                  { key: 'code', label: t('import.col.code') },
                  { key: 'quantity', label: t('import.field.quantity'), num: true },
                  { key: 'amount', label: t('import.col.amount'), num: true },
                ]}
                rows={() =>
                  plan.unmatched.map((u) => ({
                    label: u.label,
                    code: unmatchedCode(u),
                    quantity: fmtQty(u.quantity, u.unit),
                    amount: eur(u.totalTtcMicros),
                  }))
                }
              />
            </Panel>
          )}

          {plan.rejected.length > 0 && (
            <Panel
              title={t('import.sales.rejected.title', { count: plan.rejected.length })}
              data-testid="rejected"
            >
              <Text>
                {t('import.sales.rejected.total', {
                  amount: eur(plan.rejectedTotalTtcMicros),
                })}
              </Text>
              <PagedTable
                columns={[
                  { key: 'line', label: t('import.col.line'), num: true },
                  { key: 'file', label: t('import.col.file') },
                  { key: 'amount', label: t('import.col.amount'), num: true },
                  { key: 'issues', label: t('import.col.issues') },
                ]}
                rows={() =>
                  plan.rejected.map((r) => ({
                    line: r.line,
                    file: r.file,
                    amount: r.totalTtcMicros === null ? '' : eur(r.totalTtcMicros),
                    issues: r.issues.map(issueText).join(' · '),
                  }))
                }
              />
            </Panel>
          )}

          <Inline>
            <Button
              variant="secondary"
              icon="file-text"
              onClick={() => downloadCsv('rapport-ventes.csv', exportRows(plan))}
            >
              {t('import.report.export')}
            </Button>
          </Inline>
          {toWrite === 0 && <Banner tone="info" title={t('import.report.nothingToWrite')} />}
          {leftOut > 0 && (
            <Banner
              tone="warning"
              title={t(leftOut > 1 ? 'import.sales.leftOut.many' : 'import.sales.leftOut.one', {
                count: leftOut,
              })}
              data-testid="left-out"
            >
              {t('import.sales.leftOut.body')}
            </Banner>
          )}
          <Inline gap={3} justify="between">
            <Button variant="secondary" onClick={() => setStep('mapping')}>
              {t('import.back')}
            </Button>
            <Button
              variant="primary"
              size="lg"
              disabled={toWrite === 0 || ticket.open || !!busy || applying}
              onClick={() => lock.run('apply', apply)}
            >
              {leftOut === 0
                ? t('import.apply')
                : t(leftOut > 1 ? 'import.sales.apply.without' : 'import.sales.apply.withoutOne', {
                    count: leftOut,
                  })}
            </Button>
          </Inline>
        </Stack>
      )}

      {progress && (
        <Dialog title={t('import.apply.title')} blocking>
          <Stack gap={3}>
            <ProgressBar
              label={t('import.sales.progress', progress)}
              value={progress.done}
              max={Math.max(progress.total, 1)}
              showValue
            />
            <Text>{t('import.apply.keepOpen')}</Text>
          </Stack>
        </Dialog>
      )}

      {step === 'result' && result && (
        <Stack gap={4}>
          <Banner tone="success" title={t('import.result.done')}>
            {t('import.sales.result', {
              written: result.written,
              unchanged: result.unchanged,
              excluded: result.excluded,
            })}
          </Banner>
          <Inline gap={3} justify="between">
            <Button variant="secondary" onClick={onClose}>
              {t('import.quit')}
            </Button>
            <Button variant="primary" size="lg" onClick={onHistory}>
              {t('import.history.open')}
            </Button>
          </Inline>
        </Stack>
      )}
    </Stack>
  );
}
