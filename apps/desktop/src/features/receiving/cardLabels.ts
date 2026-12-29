import { t } from '../../i18n';

export function cardLabels() {
  return {
    packs: t('receiving.lines.packs'),
    quantity: t('receiving.lines.qty'),
    lot: t('receiving.line.lot'),
    dlc: t('receiving.kind.dlc'),
    ddm: t('receiving.kind.ddm'),
    origin: t('receiving.line.origin'),
    price: t('receiving.line.price'),
    missing: t('receiving.card.missing'),
    edit: t('receiving.lines.edit'),
    remove: t('receiving.lines.remove'),
  };
}
