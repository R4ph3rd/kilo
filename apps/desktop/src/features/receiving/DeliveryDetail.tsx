import {
  DataTable,
  Dialog,
  EmptyState,
  eurPrecise,
  Stack,
  type DataTableRow,
} from '@kilo/design-system';
import { t } from '../../i18n';
import { fmtQty, frDate } from '../../lib/format';
import type { DeliveryInfo, ReceivingData } from './model';

export interface DeliveryDetailProps {
  info: DeliveryInfo;
  data: ReceivingData;
  onClose: () => void;
}

/** Read-only view of the lines received on one delivery. */
export function DeliveryDetail({ info, data, onClose }: DeliveryDetailProps) {
  const rows: DataTableRow[] = info.lines.map((l) => {
    const sp = data.supplierProducts.get(l.supplierProductId);
    const product = sp ? data.products.get(sp.productId) : undefined;
    const unit = product?.saleUnit ?? 'kg';
    const qty =
      unit === 'kg'
        ? (l.netWeightGrams ?? (sp?.packSizeGrams ? sp.packSizeGrams * l.packCount : null))
        : (l.netUnits ?? (sp?.packSizeUnits ? sp.packSizeUnits * l.packCount : null));
    return {
      product: product?.name ?? '',
      qty: qty === null ? '' : fmtQty(qty, unit),
      lot: l.lotNumber ?? t('receiving.lines.noLot'),
      dlc: l.expiry ? frDate(l.expiry) : '—',
      price: eurPrecise(l.priceMicros),
    };
  });
  return (
    <Dialog
      title={t('receiving.detail.title', {
        number: info.delivery.deliveryNoteNumber,
        supplier: info.supplierName,
      })}
      confirmLabel={t('receiving.detail.close')}
      cancelLabel={t('common.cancel')}
      onConfirm={onClose}
      onCancel={onClose}
    >
      <Stack gap={3}>
        <small className="caption">{frDate(info.delivery.date)}</small>
        {rows.length === 0 ? (
          <EmptyState icon="truck" title={t('receiving.detail.empty')}>
            {t('receiving.detail.emptyBody')}
          </EmptyState>
        ) : (
          <DataTable
            caption={t('receiving.detail.lines')}
            columns={[
              { key: 'product', label: t('receiving.lines.product') },
              { key: 'qty', label: t('receiving.lines.qty'), num: true },
              { key: 'lot', label: t('receiving.lines.lot') },
              { key: 'dlc', label: t('receiving.lines.dlc') },
              { key: 'price', label: t('receiving.lines.price'), num: true },
            ]}
            rows={rows}
          />
        )}
      </Stack>
    </Dialog>
  );
}
