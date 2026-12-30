import {
  Banner,
  Button,
  Dialog,
  Grid,
  Inline,
  KeyValueList,
  Panel,
  ProgressBar,
  StepIndicator,
  Stack,
  Text,
  eur,
  eurPrecise,
  type DataTableRow,
} from '@kilo/design-system';
import type { ImportInput, ProductRow, ReferenceRow, StockRow, SupplierRow } from '@kilo/core';
import { KiloError, type ImportPlan } from '@kilo/db';
import { useState } from 'react';
import { Provisional } from '../Provisional';
import { useWriteLock } from '../../lib/useWriteLock';
import { holdAppBusy } from '../../app/busy';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { frDate } from '../../lib/format';
import {
  CsvPicker,
  FileErrorBanner,
  PagedTable,
  SourceSelect,
  TicketOpenBanner,
  useOpenTicket,
  useParser,
} from './common';
import { planOptions, type Defaults } from './defaults';
import { initialMapping, missingGroups, rememberMapping } from './mapping';
import { MappingPanel } from './MappingPanel';
import type { FileSummary, Mapping } from './parser';
import { Report, type Resolutions } from './Report';
import { issueText } from './report';
import { swallowedIn, SwallowedRows } from './SwallowedRows';
import { ToComplete } from './ToComplete';

const SLOTS = ['suppliers', 'products', 'references', 'stock'] as const;
type Slot = (typeof SLOTS)[number];
type Step = 'files' | 'mapping' | 'preview' | 'report' | 'result';
const STEPS = ['files', 'mapping', 'preview', 'report', 'import', 'result'] as const;
type Built = Partial<Record<Slot, (SupplierRow | ProductRow | ReferenceRow | StockRow)[]>>;

const PREVIEW_ROWS = 8;
/** A catalogue change during the import asks for a new plan; this many, then the person decides. */
const ATTEMPTS = 3;

/** Money, quantities and rates of a built row, as the database will read them. */
function shown(field: string, row: Record<string, unknown>): string {
  const key =
    (
      {
        unit: 'saleUnit',
        vatRate: 'vatBps',
        sellingPriceTtc: 'sellingPriceTtcMicros',
        purchasePriceHt: 'purchasePriceHtMicros',
        packSizeKg: 'packSizeGrams',
        dlcKind: 'expiryKind' in row ? 'expiryKind' : 'dlcKind',
      } as Record<string, string>
    )[field] ?? field;
  const value = row[key];
  if (value === undefined) return '';
  if (field === 'sellingPriceTtc') return eur(value as number);
  if (field === 'purchasePriceHt') return eurPrecise(value as number);
  if (field === 'vatRate') return `${(value as number) / 100} %`.replace('.', ',');
  if (['packSizeKg', 'packSizeUnits', 'quantity'].includes(field))
    return String((value as number) / 1000).replace('.', ',');
  if (field === 'unit') return t(`import.unit.${value as string}`);
  if (field === 'kind') return t(`import.kind.${value as string}`);
  if (field === 'expiry') return frDate(value as string);
  if (field === 'allergens') return (value as string[]).join(', ') || t('import.allergens.none');
  return String(value);
}

export function CatalogueWizard({
  onClose,
  onSales,
}: {
  onClose: () => void;
  onSales: () => void;
}) {
  const { kilo } = useServices();
  const parser = useParser();
  const ticket = useOpenTicket();
  const [step, setStep] = useState<Step>('files');
  const [source, setSource] = useState('geskopro');
  const [files, setFiles] = useState<Partial<Record<Slot, FileSummary>>>({});
  const [mappings, setMappings] = useState<
    Partial<Record<Slot, { mapping: Mapping; reused: boolean }>>
  >({});
  const [built, setBuilt] = useState<Built>({});
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [defaults, setDefaults] = useState<Defaults>(() => ({
    category: t('import.defaults.category.value'),
    vatBps: 550,
    kind: '',
    queueLabels: false,
  }));
  const [resolutions, setResolutions] = useState<Resolutions>({});
  const [confirmed, setConfirmed] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [reading, setReading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ events: number; complete: boolean } | null>(null);
  // One launch at a time, from the first tap: the ticket is read before the dialog shows.
  const lock = useWriteLock();
  const applying = lock.locked.size > 0;
  if (!kilo) return null;

  const loaded = SLOTS.filter((s) => files[s] && !files[s].error);
  const input: ImportInput = { source, ...built } as ImportInput;

  const run = async (label: string, work: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  // Counted: several files can be read at once, and none may be left behind.
  const choose = async (slot: Slot, chosen: File[]) => {
    const file = chosen[0];
    if (!file) return;
    if (files[slot]) parser.drop(files[slot].id);
    setReading((n) => n + 1);
    setError(null);
    try {
      const summary = await parser.read(file, slot);
      setFiles((f) => ({ ...f, [slot]: summary }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setReading((n) => n - 1);
    }
  };

  const remove = (slot: Slot) => {
    if (files[slot]) parser.drop(files[slot].id);
    setFiles((f) => ({ ...f, [slot]: undefined }));
  };

  const toMapping = () => {
    setMappings(
      Object.fromEntries(
        loaded.map((s) => {
          const f = files[s]!;
          return [s, initialMapping(source, s, f.headers, f.hiddenColumns, f.suggested)];
        }),
      ),
    );
    setStep('mapping');
  };

  const toPreview = () =>
    void run('build', async () => {
      const next: Built = {};
      for (const slot of loaded) {
        const { mapping } = mappings[slot]!;
        rememberMapping(source, slot, files[slot]!.headers, mapping);
        next[slot] = await parser.build(files[slot]!, slot, mapping);
      }
      setBuilt(next);
      setStep('preview');
    });

  /** Dry run with these choices: nothing is written. */
  const replan = (d: Defaults, r: Resolutions) =>
    run('plan', async () => {
      setPlan(await kilo.planImport(input, planOptions(d, r)));
      setStep('report');
    });

  const startPlan = () => {
    // New rows: the earlier choices are about lines that may be gone.
    setResolutions({});
    setConfirmed(false);
    setAcknowledged(false);
    setStale(false);
    void replan(defaults, {});
  };

  const apply = async () => {
    if (!plan || (await ticket.check())) return;
    setError(null);
    setStale(false);
    const release = holdAppBusy();
    let current = plan;
    let events = 0;
    try {
      for (let attempt = 1; ; attempt++) {
        setProgress({ done: 0, total: 1 });
        try {
          const written = await kilo.applyImport(current, { onProgress: setProgress });
          events += written.events;
          if (written.complete || attempt === ATTEMPTS) {
            setResult({ events, complete: written.complete });
            setStep('result');
            return;
          }
        } catch (e) {
          if (!(e instanceof KiloError && e.code === 'stale_plan')) throw e;
          // Nothing written yet: the person reads the new report before anything is written.
          if (events === 0 || attempt === ATTEMPTS) {
            setStale(true);
            setConfirmed(false);
            setAcknowledged(false);
            setPlan(await kilo.planImport(input, current.options));
            return;
          }
        }
        current = await kilo.planImport(input, current.options);
      }
    } catch (e) {
      // What was written is recognised by the next plan: the import can simply be run again.
      setError(t('import.apply.failed', { reason: errorMessage(e) }));
      await kilo
        .planImport(input, current.options)
        .then(setPlan)
        .catch(() => undefined);
    } finally {
      setProgress(null);
      release();
    }
  };

  const writes = plan ? Object.values(plan.counts).reduce((n, c) => n + c.create + c.update, 0) : 0;
  const conflicts = plan?.items.filter((i) => i.action === 'conflict').length ?? 0;
  const newProducts = plan?.counts.product.create ?? 0;
  const ready =
    writes > 0 &&
    (newProducts === 0 || confirmed) &&
    (conflicts === 0 || acknowledged) &&
    !ticket.open &&
    !busy;
  const mappingReady = loaded.every(
    (s) => missingGroups(s, mappings[s]?.mapping ?? {}).length === 0,
  );
  const current = step === 'result' ? STEPS.length - 1 : progress ? 4 : STEPS.indexOf(step);

  return (
    <Stack gap={5} data-testid="catalogue-wizard">
      <h2 className="title">{t('import.catalogue.title')}</h2>
      <StepIndicator steps={STEPS.map((s) => t(`import.step.${s}`))} current={current} />
      {ticket.open && <TicketOpenBanner />}
      {error && <Banner tone="danger" title={error} />}
      {(busy || reading > 0) && <ProgressBar label={t(`import.busy.${busy ?? 'files'}`)} />}

      {step === 'files' && (
        <Stack gap={4}>
          <Banner tone="warning" title={t('import.before.title')}>
            {t('import.before.body')}
          </Banner>
          <Provisional id="m102" compact />
          <Provisional id="m108" compact />
          <SourceSelect value={source} onChange={setSource} />
          <Text>{t('import.files.intro')}</Text>
          <Grid min="size-offer-w" gap={4}>
            {SLOTS.map((slot) => {
              const file = files[slot];
              return (
                <Stack key={slot} gap={2} data-testid={`file-${slot}`}>
                  <CsvPicker
                    label={t(`import.files.${slot}`)}
                    hint={
                      file && !file.error
                        ? t('import.files.chosen', { name: file.name, count: file.rowCount })
                        : undefined
                    }
                    onFiles={(f) => void choose(slot, f)}
                  />
                  {file && <FileErrorBanner file={file} />}
                  {file && (
                    <Inline>
                      <Button variant="ghost" icon="x" onClick={() => remove(slot)}>
                        {t('import.files.remove', { name: file.name })}
                      </Button>
                    </Inline>
                  )}
                </Stack>
              );
            })}
          </Grid>
          <Inline gap={3} justify="between">
            <Button variant="secondary" onClick={onClose}>
              {t('import.quit')}
            </Button>
            <Button
              variant="primary"
              size="lg"
              disabled={loaded.length === 0 || ticket.open || reading > 0}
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
          {loaded.map((slot) => (
            <MappingPanel
              key={slot}
              target={slot}
              file={files[slot]!}
              title={t('import.mapping.title', {
                kind: t(`import.files.${slot}`),
                name: files[slot]!.name,
              })}
              mapping={mappings[slot]?.mapping ?? {}}
              reused={mappings[slot]?.reused ?? false}
              onChange={(mapping) =>
                setMappings((m) => ({ ...m, [slot]: { mapping, reused: false } }))
              }
            />
          ))}
          <Inline gap={3} justify="between">
            <Button variant="secondary" onClick={() => setStep('files')}>
              {t('import.back')}
            </Button>
            <Button
              variant="primary"
              size="lg"
              disabled={!mappingReady || !!busy}
              onClick={toPreview}
            >
              {t('import.next')}
            </Button>
          </Inline>
        </Stack>
      )}

      {step === 'preview' && (
        <Stack gap={4}>
          {loaded.map((slot) => {
            const rows = built[slot] ?? [];
            const fields = Object.keys(mappings[slot]?.mapping ?? {});
            const bad = rows.filter((r) => r.issues.length > 0).length;
            return (
              <Panel
                key={slot}
                title={t('import.preview.title', {
                  kind: t(`import.files.${slot}`),
                  count: rows.length,
                })}
              >
                <Text variant="caption">{t('import.preview.issues', { count: bad })}</Text>
                <PagedTable
                  caption={t(`import.files.${slot}`)}
                  columns={[
                    { key: 'line', label: t('import.col.line'), num: true },
                    ...fields.map((f) => ({ key: f, label: t(`import.field.${f}`) })),
                    { key: 'issues', label: t('import.col.issues') },
                  ]}
                  rows={rows.slice(0, PREVIEW_ROWS).map((row): DataTableRow => ({
                    line: row.line,
                    ...Object.fromEntries(
                      fields.map((f) => [f, shown(f, row as unknown as Record<string, unknown>)]),
                    ),
                    issues: row.issues.map(issueText).join(' · '),
                  }))}
                />
              </Panel>
            );
          })}
          <Inline gap={3} justify="between">
            <Button variant="secondary" onClick={() => setStep('mapping')}>
              {t('import.back')}
            </Button>
            <Button variant="primary" size="lg" disabled={!!busy} onClick={startPlan}>
              {t('import.preview.simulate')}
            </Button>
          </Inline>
        </Stack>
      )}

      {step === 'report' && plan && (
        <Stack gap={4}>
          <Banner tone="info" title={t('import.report.nothingWritten')} />
          <Provisional id="m102" compact />
          <Provisional id="m107" compact />
          <Provisional id="m108" compact />
          <SwallowedRows
            items={swallowedIn([
              ...(input?.suppliers ?? []),
              ...(input?.products ?? []),
              ...(input?.references ?? []),
              ...(input?.stock ?? []),
            ])}
          />
          {stale && (
            <Banner tone="warning" title={t('import.stale.title')}>
              {t('import.stale.body')}
            </Banner>
          )}
          <Report
            plan={plan}
            input={input}
            defaults={defaults}
            resolutions={resolutions}
            busy={!!busy}
            confirmed={confirmed}
            acknowledged={acknowledged}
            onConfirmed={setConfirmed}
            onAcknowledged={setAcknowledged}
            onDefaults={(d) => {
              setDefaults(d);
              setConfirmed(false);
              void replan(d, resolutions);
            }}
            onResolutions={(r) => {
              setResolutions(r);
              setAcknowledged(false);
              void replan(defaults, r);
            }}
          />
          {writes === 0 && <Banner tone="info" title={t('import.report.nothingToWrite')} />}
          <Inline gap={3} justify="between">
            <Button variant="secondary" disabled={applying} onClick={() => setStep('preview')}>
              {t('import.back')}
            </Button>
            <Button
              variant="primary"
              size="lg"
              disabled={!ready || applying}
              onClick={() => lock.run('apply', apply)}
            >
              {t('import.apply')}
            </Button>
          </Inline>
        </Stack>
      )}

      {progress && (
        <Dialog title={t('import.apply.title')} blocking>
          <Stack gap={3}>
            <ProgressBar
              label={t('import.apply.progress', progress)}
              value={progress.done}
              max={Math.max(progress.total, 1)}
              showValue
            />
            <Text>{t('import.apply.keepOpen')}</Text>
          </Stack>
        </Dialog>
      )}

      {step === 'result' && plan && result && (
        <Stack gap={4}>
          {result.complete ? (
            <Banner tone="success" title={t('import.result.done')} />
          ) : (
            <Banner
              tone="warning"
              title={t('import.result.partial')}
              action={
                <Button variant="secondary" onClick={() => void replan(defaults, resolutions)}>
                  {t('import.result.resume')}
                </Button>
              }
            />
          )}
          <Panel title={t('import.result.title')}>
            <KeyValueList
              items={[
                ...(['supplier', 'product', 'reference', 'stock'] as const).map((e) => ({
                  key: e,
                  label: t(`import.entity.${e}`),
                  value: t('import.result.counts', {
                    created: plan.counts[e].create,
                    updated: plan.counts[e].update,
                  }),
                })),
                {
                  key: 'left',
                  label: t('import.result.left'),
                  value: String(
                    conflicts + plan.items.filter((i) => i.action === 'rejected').length,
                  ),
                },
              ]}
            />
          </Panel>
          <ToComplete source={source} />
          <Inline gap={3} justify="between">
            <Button variant="secondary" onClick={onClose}>
              {t('import.quit')}
            </Button>
            <Button variant="primary" size="lg" onClick={onSales}>
              {t('import.result.sales')}
            </Button>
          </Inline>
        </Stack>
      )}
    </Stack>
  );
}
