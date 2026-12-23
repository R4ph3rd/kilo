import {
  ActionFeedback,
  Banner,
  Button,
  Dialog,
  Inline,
  Panel,
  Stack,
  Text,
  TextField,
} from '@kilo/design-system';
import { DEFAULT_DYNAMIC_PARAMS, validateDynamicParams } from '@kilo/core';
import { dynamicParamsOf, KiloError } from '@kilo/db';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import {
  fieldsInError,
  toForm,
  toParams,
  weightsWarning,
  type DynamicForm,
  type FieldKey,
} from './dynamicParams';

type Outcome = 'saved' | 'reset' | null;

/** Manager-only « Caisse dynamique » section: the parameters of the dynamic grid. */
export function DynamicSettings() {
  const { kilo, session } = useServices();
  const saved = useKiloQuery(async (k) => dynamicParamsOf(await k.state()));
  const [edits, setEdits] = useState<DynamicForm | null>(null);
  const [problems, setProblems] = useState<Set<FieldKey>>(new Set());
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [shown, setShown] = useState(0);
  const [fault, setFault] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!kilo || !saved || session.user?.role !== 'manager') return null;
  const form = edits ?? toForm(saved);
  const set = (key: keyof DynamicForm) => (e: { target: { value: string } }) => {
    setOutcome(null);
    setEdits({ ...form, [key]: e.target.value });
  };

  /** Saves, then asks for a grid recompute that shows at the next idle moment. */
  const persist = async (next: DynamicForm, done: Exclude<Outcome, null>) => {
    setOutcome(null);
    setFault(null);
    const params = toParams(next, saved);
    const local = validateDynamicParams(params).map((e) => `${e.field}: ${e.message}`);
    if (local.length > 0) {
      setProblems(fieldsInError(local));
      return;
    }
    try {
      await kilo.saveDynamicParams(params);
    } catch (e) {
      if (e instanceof KiloError && e.data?.problems) setProblems(fieldsInError(e.data.problems));
      else setFault(errorMessage(e));
      return;
    }
    setProblems(new Set());
    setEdits(null);
    setOutcome(done);
    setShown((n) => n + 1);
    await kilo.recomputeGrid('opening').catch(() => undefined);
  };

  const err = (k: FieldKey) => (problems.has(k) ? t(`settings.dyn.err.${k}`) : undefined);

  return (
    <Panel raised title={t('settings.dyn.title')} data-testid="dynamic-settings">
      <Stack gap={4}>
        <small className="caption">{t('settings.dyn.intro')}</small>
        {fault && <Banner tone="danger" title={fault} />}
        {weightsWarning(form) && <Banner tone="warning" title={t('settings.dyn.weights.warn')} />}
        <b className="heading">{t('settings.dyn.weights')}</b>
        <Inline gap={4} align="start">
          <TextField
            label={t('settings.dyn.weights.pop')}
            description={t('settings.dyn.help.pop')}
            inputMode="decimal"
            suffix="%"
            value={form.pop}
            onChange={set('pop')}
            error={err('weights')}
          />
          <TextField
            label={t('settings.dyn.weights.arr')}
            description={t('settings.dyn.help.arr')}
            inputMode="decimal"
            suffix="%"
            value={form.arr}
            onChange={set('arr')}
          />
          <TextField
            label={t('settings.dyn.weights.clr')}
            description={t('settings.dyn.help.clr')}
            inputMode="decimal"
            suffix="%"
            value={form.clr}
            onChange={set('clr')}
          />
        </Inline>
        <TextField
          label={t('settings.dyn.zoneSize')}
          description={t('settings.dyn.help.zoneSize')}
          hint={t('settings.dyn.zoneSize.hint')}
          inputMode="numeric"
          value={form.zoneSize}
          onChange={set('zoneSize')}
          error={err('zoneSize')}
        />
        <b className="heading">{t('settings.dyn.clearance')}</b>
        <Inline gap={4} align="start">
          <TextField
            label={t('settings.dyn.clearance.fresh')}
            description={t('settings.dyn.help.fresh')}
            inputMode="decimal"
            suffix={t('settings.dyn.days')}
            value={form.fresh}
            onChange={set('fresh')}
            error={err('fresh')}
          />
          <TextField
            label={t('settings.dyn.clearance.dry')}
            description={t('settings.dyn.help.dry')}
            inputMode="decimal"
            suffix={t('settings.dyn.days')}
            value={form.dry}
            onChange={set('dry')}
            error={err('dry')}
          />
        </Inline>
        <Inline gap={4} align="start">
          <TextField
            label={t('settings.dyn.cover')}
            description={t('settings.dyn.help.coverDays')}
            hint={t('settings.dyn.cover.hint')}
            inputMode="decimal"
            suffix={t('settings.dyn.days')}
            value={form.coverDays}
            onChange={set('coverDays')}
            error={err('coverDays')}
          />
          <TextField
            label={t('settings.dyn.arrival')}
            description={t('settings.dyn.help.arrivalWindowHours')}
            hint={t('settings.dyn.arrival.hint')}
            inputMode="decimal"
            suffix={t('settings.dyn.hours')}
            value={form.arrivalWindowHours}
            onChange={set('arrivalWindowHours')}
            error={err('arrivalWindowHours')}
          />
        </Inline>
        <Stack gap={1}>
          <Text variant="caption" muted id="dyn-help-save">
            {t('settings.dyn.help.save')}
          </Text>
          <Text variant="caption" muted id="dyn-help-reset">
            {t('settings.dyn.help.reset')}
          </Text>
        </Stack>
        <Inline justify="end" align="center">
          <ActionFeedback
            message={outcome ? t(`settings.dyn.done.${outcome}`) : undefined}
            triggerKey={shown}
            onDismiss={() => setOutcome(null)}
          />
          <Button
            variant="secondary"
            icon="return"
            aria-describedby="dyn-help-reset"
            onClick={() => setConfirmReset(true)}
          >
            {t('settings.dyn.reset')}
          </Button>
          <Button
            variant="primary"
            icon="check"
            aria-describedby="dyn-help-save"
            onClick={() => void persist(form, 'saved')}
          >
            {t('settings.dyn.save')}
          </Button>
        </Inline>
      </Stack>
      {confirmReset && (
        <Dialog
          title={t('settings.dyn.reset.title')}
          confirmLabel={t('settings.dyn.reset.confirm')}
          onConfirm={() => {
            setConfirmReset(false);
            void persist(toForm(DEFAULT_DYNAMIC_PARAMS), 'reset');
          }}
          onCancel={() => setConfirmReset(false)}
        >
          {t('settings.dyn.reset.body')}
        </Dialog>
      )}
    </Panel>
  );
}
