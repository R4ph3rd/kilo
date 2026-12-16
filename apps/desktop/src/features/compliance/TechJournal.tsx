import { DataTable, EmptyState, Grid, Panel, Select, Stack, TextField } from '@kilo/design-system';
import { TECH_EVENT_KINDS, type TechEventKind } from '@kilo/core';
import { useState } from 'react';
import { useKiloQuery } from '../../app/services';
import { t } from '../../i18n';
import { frDateTime } from '../../lib/format';

const ALL = 'all';
const MAX_ROWS = 200;

/** The technical events journal (JET), newest first, filtered by kind and by date. */
export function TechJournal() {
  const [kind, setKind] = useState<string>(ALL);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const records = useKiloQuery(
    (k) =>
      k.techJournal({
        ...(kind !== ALL ? { kind: kind as TechEventKind } : {}),
        ...(from !== '' ? { from } : {}),
        ...(to !== '' ? { to } : {}),
      }),
    [kind, from, to],
  );
  const list = [...(records ?? [])].reverse();
  const shown = list.slice(0, MAX_ROWS);
  return (
    <Panel raised title={t('compliance.jet.title')} data-testid="tech-journal">
      <Stack gap={4}>
        <Grid min="size-ticket-w" gap={4}>
          <Select
            label={t('compliance.jet.kind')}
            options={[
              { value: ALL, label: t('compliance.jet.allKinds') },
              ...TECH_EVENT_KINDS.map((k) => ({ value: k, label: t(`compliance.jet.kind.${k}`) })),
            ]}
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          />
          <TextField
            label={t('compliance.jet.from')}
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
          <TextField
            label={t('compliance.jet.to')}
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </Grid>
        {shown.length === 0 ? (
          <EmptyState icon="list" title={t('compliance.jet.none.title')}>
            {t('compliance.jet.none.body')}
          </EmptyState>
        ) : (
          <DataTable
            caption={t('compliance.jet.count', { shown: shown.length, total: list.length })}
            columns={[
              { key: 'at', label: t('compliance.jet.col.at') },
              { key: 'kind', label: t('compliance.jet.kind') },
              { key: 'detail', label: t('compliance.jet.col.detail') },
              { key: 'actor', label: t('compliance.jet.col.actor') },
            ]}
            rows={shown.map((r) => ({
              at: frDateTime(r.at),
              kind: t(`compliance.jet.kind.${r.kind}`),
              detail:
                r.kind === 'register.replaced' && r.replacedDeviceId
                  ? t('compliance.jet.replaced', { device: r.replacedDeviceId })
                  : (r.detail ?? ''),
              actor: r.actor,
            }))}
          />
        )}
      </Stack>
    </Panel>
  );
}
