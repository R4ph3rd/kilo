import {
  Banner,
  Button,
  CategoryTabs,
  Checkbox,
  DataTable,
  Dialog,
  eur,
  Grid,
  Inline,
  KeyValueList,
  Panel,
  Select,
  Stack,
  Text,
  TextField,
} from '@kilo/design-system';
import type { ImportInput, ProductKind } from '@kilo/core';
import type { ImportItem, ImportOptions, ImportPlan } from '@kilo/db';
import { useEffect, useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { PagedTable } from './common';
import { VAT_CHOICES, type Defaults } from './defaults';
import { downloadCsv } from './export';
import {
  appliedDefaults,
  choicesOf,
  issueText,
  keysResolvedBy,
  outcomeText,
  reportRows,
  toResolution,
  type Choice,
} from './report';

export type Resolutions = NonNullable<ImportOptions['resolutions']>;

const ACTIONS = ['conflict', 'rejected', 'create', 'update', 'unchanged'] as const;
const ENTITIES = ['supplier', 'product', 'reference', 'stock'] as const;
const KINDS: ProductKind[] = ['bulk', 'produce', 'packaged'];

const vatLabel = (bps: number) =>
  t('import.vat', {
    rate: `${Math.floor(bps / 100)}${bps % 100 ? `,${String(bps % 100).replace(/0$/, '')}` : ''}`,
  });

interface Catalogue {
  names: Map<string, string>;
  prices: Map<string, number>;
}

/** Names of the existing entities a conflict points to, and the prices an update replaces. */
function useCatalogue(plan: ImportPlan): Catalogue {
  const { kilo } = useServices();
  const [found, setFound] = useState<Catalogue>({ names: new Map(), prices: new Map() });
  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!kilo) return;
      const state = await kilo.state();
      const names = new Map<string, string>();
      const prices = new Map<string, number>();
      for (const item of plan.items) {
        for (const id of [...(item.candidates ?? []), item.targetId ?? '']) {
          const name = state.products.get(id)?.name ?? state.suppliers.get(id)?.name;
          if (name !== undefined) names.set(id, name);
        }
        if (item.targetId && item.changes?.includes('sellingPriceTtc')) {
          const price = await kilo.queries.priceOf(item.targetId);
          if (price) prices.set(item.targetId, price.priceTtcMicros);
        }
      }
      if (alive) setFound({ names, prices });
    })();
    return () => {
      alive = false;
    };
  }, [kilo, plan]);
  return found;
}

function ConflictDialog({
  item,
  choices,
  names,
  onCancel,
  onChoose,
}: {
  item: ImportItem;
  choices: Choice[];
  names: Map<string, string>;
  onCancel: () => void;
  onChoose: (choice: Choice) => void;
}) {
  const [choice, setChoice] = useState<Choice | ''>('');
  const label = (c: Choice) => {
    if (c.startsWith('link:'))
      return t('import.choice.link', { name: names.get(c.slice(5)) ?? '' });
    if (c === 'skip') return t('import.choice.skip');
    if (item.reason === 'code_taken') return t('import.choice.withoutCode');
    if (item.reason === 'product_has_stock') return t('import.choice.addStock');
    return t('import.choice.create');
  };
  const candidates = (item.candidates ?? []).map((id) => names.get(id)).filter(Boolean);
  return (
    <Dialog
      title={t('import.conflict.title', { label: item.label })}
      confirmLabel={t('import.conflict.apply')}
      confirmDisabled={choice === ''}
      onCancel={onCancel}
      onConfirm={() => choice !== '' && onChoose(choice)}
    >
      <Stack gap={3}>
        <Text>
          {item.line === null
            ? t('import.conflict.named', { entity: t(`import.entity.${item.entity}`) })
            : t('import.conflict.where', { line: item.line, file: item.file ?? '' })}
        </Text>
        <Text>{outcomeText(item)}</Text>
        {candidates.length > 0 && (
          <Text>{t('import.conflict.candidates', { names: candidates.join(', ') })}</Text>
        )}
        <Select
          label={t('import.conflict.choice')}
          value={choice}
          options={[
            { value: '', label: t('import.conflict.pick') },
            ...choices.map((c) => ({ value: c, label: label(c) })),
          ]}
          onChange={(e) => setChoice(e.target.value as Choice)}
        />
      </Stack>
    </Dialog>
  );
}

export function Report({
  plan,
  input,
  defaults,
  resolutions,
  busy,
  confirmed,
  acknowledged,
  onDefaults,
  onResolutions,
  onConfirmed,
  onAcknowledged,
}: {
  plan: ImportPlan;
  input: ImportInput;
  defaults: Defaults;
  resolutions: Resolutions;
  busy: boolean;
  confirmed: boolean;
  acknowledged: boolean;
  onDefaults: (defaults: Defaults) => void;
  onResolutions: (resolutions: Resolutions) => void;
  onConfirmed: (value: boolean) => void;
  onAcknowledged: (value: boolean) => void;
}) {
  const { names, prices } = useCatalogue(plan);
  const [tab, setTab] = useState<string>('');
  const [solving, setSolving] = useState<ImportItem | null>(null);
  const [category, setCategory] = useState(defaults.category);

  const byAction = (action: string) => plan.items.filter((i) => i.action === action);
  const conflicts = byAction('conflict');
  const active = tab || ACTIONS.find((a) => byAction(a).length > 0) || 'create';
  const known = new Set(names.keys());
  const applied = appliedDefaults(plan, input, defaults.kind !== '');
  const priceChanges = plan.items.filter((i) => i.changes?.includes('sellingPriceTtc'));
  const tabLabel = (a: (typeof ACTIONS)[number]) =>
    t('import.report.tab', { action: t(`import.action.${a}`), count: byAction(a).length });
  const newPrice = (item: ImportItem) =>
    input.products?.find((r) => r.file === item.file && r.line === item.line)
      ?.sellingPriceTtcMicros;

  return (
    <Stack gap={5}>
      <Panel title={t('import.report.summary')}>
        <DataTable
          caption={t('import.report.summary')}
          columns={[
            { key: 'entity', label: t('import.col.entity') },
            ...ACTIONS.map((a) => ({ key: a, label: t(`import.action.${a}`), num: true })),
          ]}
          rows={ENTITIES.map((e) => ({ entity: t(`import.entity.${e}`), ...plan.counts[e] }))}
        />
        <Inline>
          <Button
            variant="secondary"
            icon="file-text"
            onClick={() => downloadCsv('rapport-import.csv', reportRows(plan.items))}
          >
            {t('import.report.export')}
          </Button>
        </Inline>
      </Panel>

      <Panel title={t('import.defaults.title')} data-testid="import-defaults">
        <KeyValueList
          items={[
            {
              key: 'vat',
              label: t('import.defaults.vatApplied', { value: vatLabel(defaults.vatBps) }),
              value: t('import.defaults.products', { count: applied.vat }),
            },
            {
              key: 'category',
              label: t('import.defaults.categoryApplied', { value: defaults.category }),
              value: t('import.defaults.products', { count: applied.category }),
            },
            ...(defaults.kind
              ? [
                  {
                    key: 'kind',
                    label: t('import.defaults.kindApplied', {
                      value: t(`import.kind.${defaults.kind}`),
                    }),
                    value: t('import.defaults.products', { count: applied.kind }),
                  },
                ]
              : [
                  {
                    key: 'kind',
                    label: t('import.defaults.kindFromUnit'),
                    value: t('import.defaults.products', { count: applied.kindFromUnit }),
                  },
                ]),
            {
              key: 'unit',
              label: t('import.defaults.unitFromKind'),
              value: t('import.defaults.products', { count: applied.unit }),
            },
          ]}
        />
        <Grid min="size-card-w" gap={3}>
          <Select
            label={t('import.defaults.vat')}
            value={String(defaults.vatBps)}
            disabled={busy}
            options={VAT_CHOICES.map((v) => ({ value: String(v), label: vatLabel(v) }))}
            onChange={(e) => onDefaults({ ...defaults, vatBps: Number(e.target.value) })}
          />
          <TextField
            label={t('import.defaults.category')}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            onBlur={() => {
              if (category.trim() && category !== defaults.category)
                onDefaults({ ...defaults, category: category.trim() });
            }}
          />
          <Select
            label={t('import.defaults.kind')}
            value={defaults.kind}
            disabled={busy}
            options={[
              { value: '', label: t('import.defaults.kind.none') },
              ...KINDS.map((k) => ({ value: k, label: t(`import.kind.${k}`) })),
            ]}
            onChange={(e) => onDefaults({ ...defaults, kind: e.target.value as Defaults['kind'] })}
          />
        </Grid>
        <Checkbox
          label={t('import.defaults.labels')}
          checked={defaults.queueLabels}
          onChange={(e) => onDefaults({ ...defaults, queueLabels: e.target.checked })}
        />
        {applied.newProducts > 0 && (
          <Checkbox
            label={t('import.defaults.confirm', { vat: vatLabel(defaults.vatBps) })}
            checked={confirmed}
            onChange={(e) => onConfirmed(e.target.checked)}
          />
        )}
      </Panel>

      {priceChanges.length > 0 && (
        <Panel
          title={t('import.prices.title', { count: priceChanges.length })}
          data-testid="import-price-changes"
        >
          <Banner tone="warning" title={t('import.prices.warning')} />
          <PagedTable
            caption={t('import.prices.title', { count: priceChanges.length })}
            columns={[
              { key: 'line', label: t('import.col.line'), num: true },
              { key: 'label', label: t('import.col.label') },
              { key: 'before', label: t('import.prices.before'), num: true },
              { key: 'after', label: t('import.prices.after'), num: true },
            ]}
            rows={() =>
              priceChanges.map((i) => {
                const before = prices.get(i.targetId ?? '');
                const after = newPrice(i);
                return {
                  line: i.line,
                  label: i.label,
                  before: before === undefined ? t('import.prices.none') : eur(before),
                  after: after === undefined ? '' : eur(after),
                };
              })
            }
          />
        </Panel>
      )}

      {conflicts.length > 0 && (
        <Banner tone="warning" title={t('import.conflicts.title', { count: conflicts.length })}>
          {t('import.conflicts.body')}
        </Banner>
      )}
      {Object.keys(resolutions).length > 0 && (
        <Inline gap={3} align="center">
          <Text as="span" variant="caption">
            {t('import.conflicts.resolved', { count: Object.keys(resolutions).length })}
          </Text>
          <Button variant="ghost" icon="return" disabled={busy} onClick={() => onResolutions({})}>
            {t('import.conflicts.reset')}
          </Button>
        </Inline>
      )}

      <Panel title={t('import.report.lines')} data-testid="import-lines">
        <CategoryTabs
          categories={ACTIONS.map(tabLabel)}
          active={tabLabel(active as (typeof ACTIONS)[number])}
          onSelect={(label) => setTab(ACTIONS.find((a) => tabLabel(a) === label) ?? '')}
        />
        <PagedTable
          key={active}
          caption={t(`import.action.${active}`)}
          columns={[
            { key: 'line', label: t('import.col.line'), num: true },
            { key: 'file', label: t('import.col.file') },
            { key: 'entity', label: t('import.col.entity') },
            { key: 'label', label: t('import.col.label') },
            { key: 'detail', label: t('import.col.detail') },
            ...(active === 'conflict' ? [{ key: 'actions', label: '' }] : []),
          ]}
          rows={() =>
            byAction(active).map((i) => ({
              line: i.line,
              file: i.file,
              entity: t(`import.entity.${i.entity}`),
              label: i.label,
              detail: [outcomeText(i), ...i.issues.map(issueText)].join(' · '),
              actions:
                choicesOf(i, input, known).length > 0 ? (
                  <Button variant="secondary" disabled={busy} onClick={() => setSolving(i)}>
                    {t('import.conflict.open')}
                  </Button>
                ) : null,
            }))
          }
        />
        {conflicts.length > 0 && (
          <Checkbox
            label={t('import.conflicts.acknowledge', { count: conflicts.length })}
            checked={acknowledged}
            onChange={(e) => onAcknowledged(e.target.checked)}
          />
        )}
      </Panel>

      {solving && (
        <ConflictDialog
          item={solving}
          choices={choicesOf(solving, input, known)}
          names={names}
          onCancel={() => setSolving(null)}
          onChoose={(choice) => {
            const next = { ...resolutions };
            for (const key of keysResolvedBy(solving, plan.items)) next[key] = toResolution(choice);
            setSolving(null);
            onResolutions(next);
          }}
        />
      )}
    </Stack>
  );
}
