import type { ZTotals } from '@kilo/core';
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  EmptyState,
  Inline,
  Panel,
  Stack,
  eur,
} from '@kilo/design-system';
import { dayKey, type Kilo } from '@kilo/db';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { frDate, frDateTime } from '../../lib/format';
import { fmtBps } from '../pos/model';

type ClosureEntry = Awaited<ReturnType<Kilo['closures']>>[number];

/** Details of a closed Z: its entry plus the totals stored in the `day.closed` event. */
function ZDetails({ entry, z }: { entry: ClosureEntry; z: ZTotals | null }) {
  return (
    <Stack gap={4} data-testid="z-details">
      <Stack gap={1}>
        <small className="body">{t('compliance.z.period', { period: frDate(entry.period) })}</small>
        <small className="body">{t('compliance.z.closedAt', { at: frDateTime(entry.at) })}</small>
        <small className="body">{t('compliance.z.tickets', { count: entry.salesCount })}</small>
        <small className="body">{t('compliance.z.total', { total: eur(entry.totalMicros) })}</small>
      </Stack>
      {z && (
        <>
          <DataTable
            caption={t('compliance.z.byMethod')}
            columns={[
              { key: 'method', label: t('compliance.z.col.method') },
              { key: 'net', label: t('compliance.col.total'), num: true },
            ]}
            rows={z.byMethod.map((m) => ({
              method: t(`pos.method.${m.method}`),
              net: eur(m.netMicros),
            }))}
          />
          <DataTable
            caption={t('compliance.z.byVat')}
            columns={[
              { key: 'rate', label: t('compliance.z.col.rate') },
              { key: 'ht', label: t('compliance.z.col.ht'), num: true },
              { key: 'vat', label: t('compliance.z.col.vat'), num: true },
            ]}
            rows={z.byVat.map((v) => ({
              rate: fmtBps(v.vatBps),
              ht: eur(v.baseHtMicros),
              vat: eur(v.vatMicros),
            }))}
          />
        </>
      )}
      <Inline gap={2} align="center">
        {entry.signed ? (
          <Badge tone="leaf" icon="check">
            {t('compliance.history.signed')}
          </Badge>
        ) : (
          <Badge tone="amber" icon="alert">
            {t('compliance.history.unsigned')}
          </Badge>
        )}
        {entry.signature && (
          <small className="caption" data-testid="z-signature">
            {t('compliance.z.signature', { hash: entry.signature.slice(0, 16) })}
          </small>
        )}
      </Inline>
    </Stack>
  );
}

/** Z, month and year closures of this device, newest first, with their signature status. */
export function ClosureHistory() {
  const { kilo, store } = useServices();
  const closures = useKiloQuery((k) => k.closures(), []);
  const [open, setOpen] = useState<{ entry: ClosureEntry; z: ZTotals | null } | null>(null);
  const show = async (entry: ClosureEntry) => {
    if (!kilo || entry.kind !== 'day') return;
    const s = await kilo.state();
    const rec = s.closures.get(dayKey(store?.deviceId ?? 'local', entry.period));
    setOpen({ entry, z: (rec?.payload.z as ZTotals | undefined) ?? null });
  };
  const list = [...(closures ?? [])].reverse();
  return (
    <Panel raised title={t('compliance.history.title')} data-testid="closure-history">
      {list.length === 0 ? (
        <EmptyState icon="lock" title={t('compliance.history.none.title')}>
          {t('compliance.history.none.body')}
        </EmptyState>
      ) : (
        <DataTable
          caption={t('compliance.history.title')}
          columns={[
            { key: 'kind', label: t('compliance.col.kind') },
            { key: 'period', label: t('compliance.col.period') },
            { key: 'at', label: t('compliance.col.closedAt') },
            { key: 'tickets', label: t('compliance.col.tickets'), num: true },
            { key: 'total', label: t('compliance.col.total'), num: true },
            { key: 'signed', label: t('compliance.col.signature') },
            { key: 'details', label: '' },
          ]}
          onRow={(r) => void show(list[Number(r.index)]!)}
          rowLabel={(r) => {
            const c = list[Number(r.index)]!;
            return c.kind === 'day'
              ? t('compliance.z.details', { day: frDate(c.period) })
              : `${t(`compliance.kind.${c.kind}`)} ${c.period}`;
          }}
          rows={list.map((c, index) => ({
            index,
            kind: t(`compliance.kind.${c.kind}`),
            period: c.kind === 'day' ? frDate(c.period) : c.period,
            at: (
              <Inline gap={2} align="center">
                {frDateTime(c.at)}
                {c.late && <Badge tone="amber">{t('compliance.history.late')}</Badge>}
              </Inline>
            ),
            tickets: c.salesCount,
            total: eur(c.totalMicros),
            details:
              c.kind === 'day' ? (
                <Button
                  variant="ghost"
                  onClick={(e) => {
                    e.stopPropagation();
                    void show(c);
                  }}
                >
                  {t('compliance.z.details', { day: frDate(c.period) })}
                </Button>
              ) : null,
            signed: c.signed ? (
              <Badge tone="leaf" icon="check">
                {t('compliance.history.signed')}
              </Badge>
            ) : (
              <Badge tone="amber" icon="alert">
                {t('compliance.history.unsigned')}
              </Badge>
            ),
          }))}
        />
      )}
      {open && (
        <Dialog
          title={t('compliance.z.title', { day: frDate(open.entry.period) })}
          info
          closeLabel={t('compliance.z.close')}
          onCancel={() => setOpen(null)}
        >
          <ZDetails entry={open.entry} z={open.z} />
        </Dialog>
      )}
    </Panel>
  );
}
