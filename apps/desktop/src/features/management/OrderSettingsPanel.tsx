import { validateOrderSettings, type OrderSettings } from '@kilo/core';
import {
  ActionFeedback,
  Banner,
  Button,
  Checkbox,
  Grid,
  Inline,
  Panel,
  Stack,
  Text,
  TextField,
  TimeField,
  Toggle,
} from '@kilo/design-system';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { Provisional } from '../Provisional';
import { badTimeDay, DAYS, problemMessage, toForm, toSettings, type OrderForm } from './orderForm';

/** Gestion > « Commandes en ligne » (manager): switch, pickup slots and opening hours. */
export function OrderSettingsPanel() {
  const { kilo, session } = useServices();
  const saved = useKiloQuery((k) => k.queries.orderSettings());
  const [edits, setEdits] = useState<OrderForm | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<{ message: string; key: number } | null>(null);

  if (!kilo || !saved || session.user?.role !== 'manager') return null;
  const form = edits ?? toForm(saved);
  const set = (next: Partial<OrderForm>) => {
    setDone(null);
    setEdits({ ...form, ...next });
  };
  const save = async (next: OrderSettings, message: string) => {
    setProblem(null);
    try {
      await kilo.saveOrderSettings(next);
      setDone((d) => ({ message, key: (d?.key ?? 0) + 1 }));
      return true;
    } catch (e) {
      setProblem(errorMessage(e));
      return false;
    }
  };
  const submit = async () => {
    const untimed = badTimeDay(form);
    if (untimed !== null) {
      setDone(null);
      setProblem(t('orders.settings.err.time', { day: t(`orders.settings.day.${untimed}`) }));
      return;
    }
    const next = toSettings(form, saved.enabled);
    const bad = validateOrderSettings(next);
    if (bad) {
      setDone(null);
      setProblem(problemMessage(bad));
      return;
    }
    if (await save(next, t('orders.settings.saved'))) setEdits(null);
  };
  const noHours = Object.values(saved.openingHours).every((h) => !h);
  const number = (key: 'slotMinutes' | 'minPrepMinutes' | 'maxDaysAhead') => ({
    inputMode: 'numeric' as const,
    value: form[key],
    onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value }),
  });

  return (
    <Panel raised title={t('orders.settings.title')} data-testid="order-settings">
      <Stack gap={4}>
        <Toggle
          label={t('orders.settings.enabled')}
          checked={saved.enabled}
          onChange={(v) =>
            void save({ ...saved, enabled: v }, t(v ? 'orders.settings.on' : 'orders.settings.off'))
          }
        />
        {saved.enabled && noHours && <Banner tone="warning" title={t('orders.settings.noHours')} />}
        <Provisional id="m93" compact />
        <Provisional id="m94" compact />
        <Inline gap={4} align="start">
          <TextField
            label={t('orders.settings.slotMinutes')}
            suffix={t('orders.settings.minutes')}
            {...number('slotMinutes')}
          />
          <TextField
            label={t('orders.settings.prep')}
            suffix={t('orders.settings.minutes')}
            {...number('minPrepMinutes')}
          />
          <TextField
            label={t('orders.settings.daysAhead')}
            suffix={t('orders.settings.days')}
            hint={t('orders.settings.daysAhead.hint')}
            {...number('maxDaysAhead')}
          />
        </Inline>
        <b className="heading">{t('orders.settings.hours')}</b>
        <Text variant="caption" muted>
          {t('orders.settings.hours.hint')}
        </Text>
        {DAYS.map((day) => {
          const h = form.hours[day];
          const name = t(`orders.settings.day.${day}`);
          const setDay = (next: Partial<OrderForm['hours'][string]>) =>
            set({ hours: { ...form.hours, [day]: { ...h!, ...next } } });
          return (
            <Grid key={day} columns={3} gap={4}>
              <Checkbox
                label={name}
                checked={h!.open}
                onChange={(e) => setDay({ open: e.target.checked })}
              />
              <TimeField
                label={t('orders.settings.opens', { day: name })}
                disabled={!h!.open}
                value={h!.from}
                invalidLabel={t('orders.settings.err.timeField')}
                onChange={(v) => setDay({ from: v })}
              />
              <TimeField
                label={t('orders.settings.closes', { day: name })}
                disabled={!h!.open}
                value={h!.to}
                invalidLabel={t('orders.settings.err.timeField')}
                onChange={(v) => setDay({ to: v })}
              />
            </Grid>
          );
        })}
        {problem && <Banner tone="danger" title={problem} />}
        <Inline justify="end" align="center">
          <ActionFeedback
            message={done?.message}
            triggerKey={done?.key}
            onDismiss={() => setDone(null)}
          />
          <Button variant="primary" icon="check" onClick={() => void submit()}>
            {t('orders.settings.save')}
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}
