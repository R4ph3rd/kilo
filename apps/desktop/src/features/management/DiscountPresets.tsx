import {
  ActionFeedback,
  Banner,
  Button,
  DataTable,
  type DataTableRow,
  eur,
  Inline,
  Panel,
  Select,
  Stack,
  TextField,
} from '@kilo/design-system';
import { MAX_DISCOUNT_PRESETS, type DiscountPreset } from '@kilo/core';
import { useState, type KeyboardEvent } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { bpsToInput, draftToPreset, presetToDraft, type PresetDraft } from './presetForm';

const EMPTY: PresetDraft = { label: '', mode: 'percent', value: '' };

/** Editor state: which preset is edited (`null` = a new one) and what is typed. */
interface Editing {
  id: string | null;
  draft: PresetDraft;
  error?: 'label' | 'percent' | 'amount';
}

const newId = (label: string, taken: Set<string>): string => {
  const slug =
    label
      .toLowerCase()
      .normalize('NFD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'remise';
  let id = slug;
  for (let n = 2; taken.has(id); n += 1) id = `${slug}-${n}`;
  return id;
};

/** Manager-only « Remises prédéfinies » section: the named discounts offered at the till. */
export function DiscountPresets() {
  const { kilo, session } = useServices();
  const saved = useKiloQuery(async (k) => k.queries.discountPresets());
  const [edited, setList] = useState<DiscountPreset[] | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [done, setDone] = useState<string | undefined>();
  const [shown, setShown] = useState(0);
  const [fault, setFault] = useState<string | null>(null);

  // The draft is the saved list until the first edit; later edits stay local until saved.
  const list = edited ?? saved;

  if (!kilo || !list || session.user?.role !== 'manager') return null;

  const change = (next: DiscountPreset[]) => {
    setDone(undefined);
    setFault(null);
    setList(next);
  };
  const submit = () => {
    if (!editing) return;
    const id = editing.id ?? newId(editing.draft.label, new Set(list.map((p) => p.id)));
    const res = draftToPreset(editing.draft, id);
    if (!res.ok) return setEditing({ ...editing, error: res.error });
    change(
      editing.id === null
        ? [...list, res.preset]
        : list.map((p) => (p.id === editing.id ? res.preset : p)),
    );
    setEditing(null);
  };
  const save = async () => {
    setFault(null);
    try {
      await kilo.saveDiscountPresets(list);
      setDone(t('management.presets.saved'));
      setShown((n) => n + 1);
    } catch (e) {
      setFault(errorMessage(e));
    }
  };

  const valueText = (p: DiscountPreset) =>
    p.mode === 'percent' ? `−${bpsToInput(p.value)} %` : `−${eur(p.value)}`;
  const setDraft = (patch: Partial<PresetDraft>) =>
    editing && setEditing({ ...editing, draft: { ...editing.draft, ...patch }, error: undefined });
  const err = (e: Editing['error']) =>
    editing?.error === e ? t(`management.presets.err.${e}`) : undefined;
  const onEditKey = (e: KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => {
    if (e.key === 'Escape') setEditing(null);
    else if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  };

  const isNew = editing?.id === null;
  const drafting = (p: DiscountPreset | null) =>
    editing !== null && (p === null ? isNew : editing.id === p.id);

  const editCells = (name: string): DataTableRow => ({
    label: (
      <TextField
        onKeyDown={onEditKey}
        label={t('management.presets.label')}
        hideLabel
        value={editing!.draft.label}
        onChange={(e) => setDraft({ label: e.target.value })}
        error={err('label')}
        autoFocus
      />
    ),
    value: (
      <Inline gap={2} align="start">
        <Select
          onKeyDown={onEditKey}
          label={t('management.presets.mode')}
          hideLabel
          value={editing!.draft.mode}
          options={[
            { value: 'percent', label: t('management.presets.mode.percent') },
            { value: 'amount', label: t('management.presets.mode.amount') },
          ]}
          onChange={(e) => setDraft({ mode: e.target.value as PresetDraft['mode'], value: '' })}
        />
        <TextField
          onKeyDown={onEditKey}
          label={t(`management.presets.value.${editing!.draft.mode}`)}
          hideLabel
          inputMode="decimal"
          suffix={editing!.draft.mode === 'percent' ? '%' : '€'}
          value={editing!.draft.value}
          onChange={(e) => setDraft({ value: e.target.value })}
          error={err(editing!.draft.mode)}
        />
      </Inline>
    ),
    actions: (
      <Inline gap={2}>
        <Button
          size="sm"
          variant="pay"
          icon="check"
          aria-label={t('management.presets.validate', { name })}
          onClick={submit}
        >
          {t('management.presets.validateShort')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
          {t('common.cancel')}
        </Button>
      </Inline>
    ),
  });

  const rows: DataTableRow[] = list.map((p) =>
    drafting(p)
      ? editCells(p.label)
      : {
          label: p.label,
          value: valueText(p),
          actions: (
            <Inline gap={2}>
              <Button
                size="sm"
                variant="secondary"
                icon="edit"
                aria-label={t('management.presets.edit', { name: p.label })}
                onClick={() => setEditing({ id: p.id, draft: presetToDraft(p) })}
              >
                {t('management.presets.editShort')}
              </Button>
              <Button
                size="sm"
                variant="danger-outline"
                icon="trash"
                aria-label={t('management.presets.remove', { name: p.label })}
                onClick={() => {
                  if (editing?.id === p.id) setEditing(null);
                  change(list.filter((q) => q.id !== p.id));
                }}
              >
                {t('management.presets.removeShort')}
              </Button>
            </Inline>
          ),
        },
  );
  if (isNew) rows.push(editCells(t('management.presets.new')));
  // Plain-text name per row: the label cell of an edited row holds an input, not text.
  const rowName = (r: DataTableRow): string => {
    const i = rows.indexOf(r);
    if (i >= list.length) return t('management.presets.new');
    return list[i]?.label ?? '';
  };

  return (
    <Panel raised title={t('management.presets.title')} data-testid="discount-presets">
      <Stack gap={4}>
        <small className="caption">{t('management.presets.intro')}</small>
        {fault && <Banner tone="danger" title={fault} />}
        {rows.length === 0 ? (
          <small className="caption">{t('management.presets.empty')}</small>
        ) : (
          <DataTable
            columns={[
              { key: 'label', label: t('management.presets.label') },
              { key: 'value', label: t('management.presets.value') },
              { key: 'actions', label: '' },
            ]}
            rows={rows}
            reorderable
            onReorder={(from, to) => {
              // The unsaved new row is not part of the list: it cannot move or be moved.
              if (from >= list.length || to >= list.length) return;
              const next = [...list];
              const [item] = next.splice(from, 1);
              next.splice(to, 0, item!);
              change(next);
            }}
            handleLabel={(r) => t('management.presets.handle', { name: rowName(r) })}
            reorderAnnounce={(e) =>
              t(`management.presets.reorder.${e.type}`, {
                name: rowName(e.row),
                pos: e.to + 1,
                total: list.length,
              })
            }
            rowEditing={(_, i) =>
              editing !== null && (isNew ? i === list.length : list[i]?.id === editing.id)
            }
          />
        )}
        {editing === null && list.length < MAX_DISCOUNT_PRESETS && (
          <Inline>
            <Button
              variant="secondary"
              icon="plus"
              onClick={() => setEditing({ id: null, draft: EMPTY })}
            >
              {t('management.presets.add')}
            </Button>
          </Inline>
        )}
        <Inline justify="end">
          <ActionFeedback message={done} triggerKey={shown} onDismiss={() => setDone(undefined)} />
          <Button variant="primary" icon="check" onClick={() => void save()}>
            {t('management.presets.save')}
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}
