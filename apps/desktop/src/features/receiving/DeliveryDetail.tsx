import {
  Banner,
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
      product: (
        <Stack gap={1}>
          {product?.name ?? ''}
          <small className="caption">
            {t('receiving.detail.lot', { lot: l.lotNumber ?? t('receiving.lines.noLot') })}
          </small>
          <small className="caption">
            {t('receiving.detail.dlc', { date: l.expiry ? frDate(l.expiry) : '—' })}
          </small>
        </Stack>
      ),
      qty: qty === null ? '' : fmtQty(qty, unit),
      price: eurPrecise(l.priceMicros),
    };
  });
  return (
    <Dialog
      title={t('receiving.detail.title', {
        number: info.delivery.deliveryNoteNumber,
        supplier: info.supplierName,
      })}
      info
      closeLabel={t('receiving.detail.close')}
      onCancel={onClose}
    >
      <Stack gap={3}>
        <small className="caption">{frDate(info.delivery.date)}</small>
        {data.validatedDespiteRemoval.includes(info.delivery.id) && (
          <Banner tone="warning" title={t('receiving.removedButValidated.title')}>
            {t('receiving.removedButValidated.body')}
          </Banner>
        )}
        {rows.length === 0 ? (
          <EmptyState icon="truck" title={t('receiving.detail.empty')}>
            {t('receiving.detail.emptyBody')}
          </EmptyState>
        ) : (
          <DataTable
            caption={t('receiving.detail.lines')}
            columns={[
              { key: 'product', label: t('receiving.detail.productLotDlc') },
              { key: 'qty', label: t('receiving.lines.qty'), num: true },
              { key: 'price', label: t('receiving.lines.price'), num: true },
            ]}
            rows={rows}
          />
        )}
      </Stack>
    </Dialog>
  );
}
