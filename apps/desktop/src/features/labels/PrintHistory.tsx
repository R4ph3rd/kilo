import { Banner, DataTable, Dialog, Stack, eur } from '@kilo/design-system';
import type { PrintQueueItem } from '@kilo/db';
import { useState } from 'react';
import { useKiloQuery } from '../../app/services';
import { t } from '../../i18n';
import { frDateTime } from '../../lib/format';
import { labelErrorMessage } from './errors';
import { LabelView } from './LabelView';
import { useLabelPrinting } from './usePrinting';

/**
 * History of a printed label: the snapshot of the first print (price, template, values) and every
 * reprint. "Réimprimer" prints that same snapshot again, whatever the price is now.
 */
export function PrintHistory({
  item,
  canPrint,
  onClose,
}: {
  item: PrintQueueItem;
  canPrint: boolean;
  onClose: () => void;
}) {
  const records = useKiloQuery((k) => k.queries.printRecords(item.id), [item.id]);
  const { reprint } = useLabelPrinting();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!records) return null;
  const original = records.find((r) => !r.reprint) ?? records[0];
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await reprint(item.id);
      onClose();
    } catch (e) {
      setError(labelErrorMessage(e));
      setBusy(false);
    }
  };
  return (
    <Dialog
      title={t('labels.history.title', { product: item.productName })}
      confirmLabel={t('labels.history.reprint')}
      cancelLabel={t('labels.history.close')}
      confirmDisabled={!canPrint || busy || !original}
      onConfirm={() => void submit()}
      onCancel={onClose}
    >
      <Stack gap={4}>
        {error && <Banner tone="danger" title={error} />}
        {original?.document && original.template ? (
          <Stack gap={2} data-testid="history-snapshot">
            <small className="caption">
              {t('labels.history.snapshot', {
                price: eur(original.document.unitPriceMicros),
                date: frDateTime(original.at),
              })}
            </small>
            <LabelView
              template={original.template}
              document={original.document}
              testId="history-label"
            />
          </Stack>
        ) : (
          <small className="caption">{t('labels.history.noSnapshot')}</small>
        )}
        <DataTable
          caption={t('labels.history.records')}
          columns={[
            { key: 'at', label: t('labels.history.col.at') },
            { key: 'type', label: t('labels.history.col.type') },
            { key: 'copies', label: t('labels.history.col.copies'), num: true },
          ]}
          rows={records.map((r) => ({
            at: frDateTime(r.at),
            type: t(r.reprint ? 'labels.history.reprint.row' : 'labels.history.first'),
            copies: r.copies,
          }))}
        />
      </Stack>
    </Dialog>
  );
}
