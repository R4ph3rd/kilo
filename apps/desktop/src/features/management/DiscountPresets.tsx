import {
  ActionFeedback,
  Banner,
  Button,
  DataTable,
  eur,
  Inline,
  Panel,
  SegmentedControl,
  Stack,
  TextField,
} from '@kilo/design-system';
import { MAX_DISCOUNT_PRESETS, type DiscountPreset } from '@kilo/core';
import { useState } from 'react';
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
  const move = (i: number, by: -1 | 1) => {
    const next = [...list];
    const [item] = next.splice(i, 1);
    next.splice(i + by, 0, item!);
    change(next);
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

  return (
    <Panel raised title={t('management.presets.title')} data-testid="discount-presets">
      <Stack gap={4}>
        <small className="caption">{t('management.presets.intro')}</small>
        {fault && <Banner tone="danger" title={fault} />}
        {list.length === 0 ? (
          <small className="caption">{t('management.presets.empty')}</small>
        ) : (
          <DataTable
            caption={t('management.presets.title')}
            columns={[
              { key: 'label', label: t('management.presets.label') },
              { key: 'value', label: t('management.presets.value'), num: true },
              { key: 'actions', label: '' },
            ]}
            rows={list.map((p, i) => ({
              label: p.label,
              value: valueText(p),
              actions: (
                <Inline gap={2}>
                  <Button
                    variant="secondary"
                    icon="chevron-up"
                    disabled={i === 0}
                    aria-label={t('management.presets.up', { name: p.label })}
                    onClick={() => move(i, -1)}
                  >
                    {t('management.presets.upShort')}
                  </Button>
                  <Button
                    variant="secondary"
                    icon="chevron-down"
                    disabled={i === list.length - 1}
                    aria-label={t('management.presets.down', { name: p.label })}
                    onClick={() => move(i, 1)}
                  >
                    {t('management.presets.downShort')}
                  </Button>
                  <Button
                    variant="secondary"
                    icon="edit"
                    aria-label={t('management.presets.edit', { name: p.label })}
                    onClick={() => setEditing({ id: p.id, draft: presetToDraft(p) })}
                  >
                    {t('management.presets.editShort')}
                  </Button>
                  <Button
                    variant="danger"
                    icon="trash"
                    aria-label={t('management.presets.remove', { name: p.label })}
                    onClick={() => change(list.filter((q) => q.id !== p.id))}
                  >
                    {t('management.presets.removeShort')}
                  </Button>
                </Inline>
              ),
            }))}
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
        {editing && (
          <Panel tone="sunken" data-testid="preset-form">
            <Stack gap={4}>
              <TextField
                label={t('management.presets.label')}
                value={editing.draft.label}
                onChange={(e) => setDraft({ label: e.target.value })}
                error={err('label')}
              />
              <SegmentedControl
                label={t('management.presets.mode')}
                options={[
                  { value: 'percent', label: t('management.presets.mode.percent') },
                  { value: 'amount', label: t('management.presets.mode.amount') },
                ]}
                value={editing.draft.mode}
                onChange={(v) => setDraft({ mode: v as PresetDraft['mode'], value: '' })}
              />
              <TextField
                label={t(`management.presets.value.${editing.draft.mode}`)}
                inputMode="decimal"
                suffix={editing.draft.mode === 'percent' ? '%' : '€'}
                value={editing.draft.value}
                onChange={(e) => setDraft({ value: e.target.value })}
                error={err(editing.draft.mode)}
              />
              <Inline justify="end">
                <Button variant="ghost" onClick={() => setEditing(null)}>
                  {t('common.cancel')}
                </Button>
                <Button variant="secondary" icon="check" onClick={submit}>
                  {t('management.presets.apply')}
                </Button>
              </Inline>
            </Stack>
          </Panel>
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
