import {
  Badge,
  ActionFeedback,
  Banner,
  Button,
  DataTable,
  EmptyState,
  Inline,
  Panel,
  Select,
  Show,
  Stack,
  TextField,
  type DataTableRow,
} from '@kilo/design-system';
import type { Kilo } from '@kilo/db';
import { useState } from 'react';
import { t } from '../../i18n';
import { errorMessage, UiError } from '../../lib/errors';
import { signalScan } from '../../lib/scanFeedback';
import { useScanner } from '../../lib/useScanner';
import { useWriteLock } from '../../lib/useWriteLock';
import { HeldCodes, type HeldCode } from './HeldCodes';
import { frDate, todayParis } from '../../lib/format';
import { canOpen, isMobileIdentity } from '../../app/access';
import { navigate } from '../../app/router';
import { useKiloQuery, useServices } from '../../app/services';
import { DuplicateCodes } from './DuplicateCodes';
import { useUnsyncedReceipts } from './useUnsyncedReceipts';
import { readDeliveryIssues } from '../issues/model';
import { DeliveryDetail } from './DeliveryDetail';
import { uniqueLabels, type ReceivingData } from './model';

export interface DeliveryStartProps {
  kilo: Kilo;
  data: ReceivingData;
  onOpen: (deliveryId: string) => void;
  /** Success confirmation of the last validation, shown under the start button. */
  feedback?: string | null;
  onFeedbackDismiss?: () => void;
  /** Parcels scanned before a delivery was open: they wait for it. */
  held: HeldCode[];
  onHeld: (codes: HeldCode[]) => void;
  /** A delivery whose detail opens with the screen (link of a warning). */
  initialDetail?: string | null;
}

export function DeliveryStart({
  kilo,
  data,
  onOpen,
  feedback,
  onFeedbackDismiss,
  held,
  onHeld,
  initialDetail = null,
}: DeliveryStartProps) {
  const { session, identity } = useServices();
  const mobile = isMobileIdentity(identity);
  const role = session.user?.role;
  // A phone only receives: the product sheet of Stock is closed to it.
  const canCreateProduct = role !== undefined && canOpen(role, 'stock', mobile);
  const unsynced = useUnsyncedReceipts();
  const labels = uniqueLabels(data.suppliers.map((s) => s.name));
  const placeholder = t('receiving.start.choose');
  const [supplier, setSupplier] = useState(placeholder);
  const [number, setNumber] = useState('');
  const [date, setDate] = useState(todayParis());
  const [newSupplier, setNewSupplier] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(initialDetail);
  const flagged = new Set(useKiloQuery(readDeliveryIssues)?.map((i) => i.deliveryId));

  // A parcel scanned here is written in no field: it waits for the delivery.
  useScanner(
    (code) => {
      onHeld([...held, { raw: code }]);
      signalScan(true);
    },
    true,
    { fields: {} },
  );

  // One write at a time: a second tap makes neither a second supplier nor a second delivery.
  const lock = useWriteLock();
  const busy = lock.locked.size > 0;

  const run = async (work: () => Promise<void>) => {
    try {
      setError(null);
      await work();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const createSupplier = () =>
    lock.run('start', () =>
      run(async () => {
        const s = await kilo.createSupplier({ name });
        setName('');
        setNewSupplier(false);
        // The new supplier is selected by its name; homonyms get a counter in the list.
        setSupplier(s.name);
      }),
    );

  const open = () =>
    lock.run('start', () =>
      run(async () => {
        const idx = labels.indexOf(supplier);
        const chosen = idx >= 0 ? data.suppliers[idx] : undefined;
        if (!chosen) throw new UiError(t('receiving.start.err.supplier'));
        if (number.trim() === '') throw new UiError(t('receiving.start.err.number'));
        const d = await kilo.openDelivery({ supplierId: chosen.id, number, date });
        setNumber('');
        onOpen(d.id);
      }),
    );

  const statusBadge = (status: string) =>
    status === 'open' ? (
      <Badge tone="amber">{t('receiving.status.open')}</Badge>
    ) : (
      <Badge tone="leaf" icon="check">
        {t('receiving.status.validated')}
      </Badge>
    );
  const marks = (d: ReceivingData['deliveries'][number]) => (
    <Inline gap={2} align="center">
      {statusBadge(d.delivery.status)}
      {flagged.has(d.delivery.id) && (
        <Badge tone="amber" icon="alert">
          {t('issues.mark')}
        </Badge>
      )}
    </Inline>
  );
  const rowAction = (d: ReceivingData['deliveries'][number]) =>
    d.delivery.status === 'open' ? (
      <Button variant="secondary" onClick={() => onOpen(d.delivery.id)}>
        {t('receiving.list.resume')}
      </Button>
    ) : (
      <Button variant="secondary" icon="file-text" onClick={() => setDetail(d.delivery.id)}>
        {t('receiving.list.detail')}
      </Button>
    );

  const rows: DataTableRow[] = data.deliveries.map((d) => ({
    number: d.delivery.deliveryNoteNumber,
    supplier: d.supplierName,
    date: frDate(d.delivery.date),
    lines: d.lines.length,
    status: marks(d),
    actions: rowAction(d),
    id: d.delivery.id,
  }));

  return (
    <Stack gap={6}>
      <HeldCodes codes={held} onDiscard={() => onHeld(held.slice(1))} />
      <Panel title={t('receiving.start.title')} raised>
        <Stack gap={4}>
          {error && <Banner tone="danger" title={error} />}
          <Inline align="end" gap={4}>
            <Select
              disabled={busy}
              label={t('receiving.start.supplier')}
              options={[placeholder, ...labels]}
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
            />
            <Button
              disabled={busy}
              variant="secondary"
              icon="plus"
              onClick={() => setNewSupplier((v) => !v)}
            >
              {t('receiving.start.newSupplier')}
            </Button>
          </Inline>
          {newSupplier && (
            <Inline align="end" gap={4}>
              <TextField
                disabled={busy}
                label={t('receiving.start.supplierName')}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Button disabled={busy} variant="secondary" icon="check" onClick={createSupplier}>
                {t('receiving.start.createSupplier')}
              </Button>
            </Inline>
          )}
          <Inline align="end" gap={4}>
            <TextField
              disabled={busy}
              label={t('receiving.start.number')}
              value={number}
              onChange={(e) => setNumber(e.target.value)}
            />
            <TextField
              disabled={busy}
              label={t('receiving.start.date')}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <Button disabled={busy} variant="primary" size="lg" icon="truck" onClick={open}>
              {t('receiving.start.open')}
            </Button>
            {canCreateProduct && (
              <Button
                disabled={busy}
                variant="secondary"
                icon="plus"
                onClick={() => navigate('stock', 'new')}
                data-testid="rcv-new-product"
              >
                {t('receiving.start.newProduct')}
              </Button>
            )}
          </Inline>
          <ActionFeedback message={feedback ?? undefined} onDismiss={onFeedbackDismiss} />
        </Stack>
      </Panel>
      {mobile && unsynced > 0 && (
        <Banner tone="info" title={t('receiving.unsynced', { count: unsynced })} />
      )}
      {role === 'manager' && <DuplicateCodes kilo={kilo} />}
      {rows.length === 0 ? (
        <EmptyState icon="truck" title={t('empty.reception.title')}>
          {t('empty.reception.body')}
        </EmptyState>
      ) : (
        <>
          <Show below="md">
            <Stack gap={3}>
              <b className="heading">{t('receiving.list.title')}</b>
              {data.deliveries.map((d) => (
                <Panel key={d.delivery.id} data-testid="delivery-card">
                  <Stack gap={2}>
                    <Inline justify="between" align="center">
                      <b className="body-lg">{d.delivery.deliveryNoteNumber}</b>
                      {marks(d)}
                    </Inline>
                    <small className="caption">
                      {[
                        d.supplierName,
                        frDate(d.delivery.date),
                        t(d.lines.length > 1 ? 'receiving.count.lines' : 'receiving.count.line', {
                          count: d.lines.length,
                        }),
                      ].join(' · ')}
                    </small>
                    {rowAction(d)}
                  </Stack>
                </Panel>
              ))}
            </Stack>
          </Show>
          <Show above="md">
            <DataTable
              caption={t('receiving.list.title')}
              columns={[
                { key: 'number', label: t('receiving.list.number') },
                { key: 'supplier', label: t('receiving.list.supplier') },
                { key: 'date', label: t('receiving.list.date') },
                { key: 'lines', label: t('receiving.list.lines'), num: true },
                { key: 'status', label: t('receiving.list.status') },
                { key: 'actions', label: '' },
              ]}
              rows={rows}
              rowLabel={(r) =>
                t('receiving.list.rowLabel', {
                  number: String(r.number),
                  supplier: String(r.supplier),
                })
              }
              onRow={(r) => {
                const id = String(r.id);
                const d = data.deliveries.find((x) => x.delivery.id === id);
                if (d?.delivery.status === 'open') onOpen(id);
                else if (d) setDetail(id);
              }}
            />
          </Show>
        </>
      )}
      {detail && data.deliveries.find((d) => d.delivery.id === detail) && (
        <DeliveryDetail
          info={data.deliveries.find((d) => d.delivery.id === detail)!}
          data={data}
          onClose={() => setDetail(null)}
        />
      )}
    </Stack>
  );
}
