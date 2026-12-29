import {
  ActionFeedback,
  Button,
  Checkbox,
  Dialog,
  EmptyState,
  Grid,
  Panel,
  Select,
  Stack,
  Text,
  TextField,
} from '@kilo/design-system';
import type { Product } from '@kilo/core';
import { EU_ALLERGENS_FR, type Kilo, type OpeningPending } from '@kilo/db';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { fmtQty, frDate, isoFromFr } from '../../lib/format';
import { PagedTable } from './common';

type Pending = Awaited<ReturnType<Kilo['queries']['openingStockToComplete']>>[number];
const ALLERGENS = Object.values(EU_ALLERGENS_FR);

const read = async (k: Kilo) => ({
  pending: await k.queries.openingStockToComplete(),
  unknown: await k.queries.productsWithoutAllergens(),
});

function StockDialog({
  entry,
  onClose,
  onSaved,
}: {
  entry: Pending;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { kilo } = useServices();
  const [lot, setLot] = useState(entry.lotNumber ?? '');
  const [date, setDate] = useState(entry.expiry ? frDate(entry.expiry) : '');
  const [kind, setKind] = useState<'DLC' | 'DDM'>(entry.dlcKind === 'DDM' ? 'DDM' : 'DLC');
  const [error, setError] = useState<string | null>(null);
  const expiry = isoFromFr(date);
  const save = async () => {
    if (!kilo || !expiry) return;
    try {
      await kilo.recordOpeningStock({
        productId: entry.productId,
        source: entry.source,
        pendingId: entry.pendingId,
        lots: [{ quantity: entry.quantity, lotNumber: lot.trim(), expiry, expiryKind: kind }],
      });
      onSaved(t('import.todo.stock.saved', { product: entry.productName }));
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Dialog
      title={t('import.todo.stock.dialog', { product: entry.productName })}
      confirmLabel={t('import.todo.save')}
      confirmDisabled={lot.trim() === '' || !expiry}
      onCancel={onClose}
      onConfirm={() => void save()}
    >
      <Stack gap={3}>
        <Text>
          {t('import.todo.stock.quantity', {
            quantity: fmtQty(entry.quantity, entry.saleUnit),
          })}
        </Text>
        <TextField
          label={t('import.field.lotNumber')}
          value={lot}
          onChange={(e) => setLot(e.target.value)}
        />
        <TextField
          label={t('import.todo.stock.date')}
          hint={t('import.todo.stock.date.hint')}
          error={date !== '' && !expiry ? t('import.issue.invalid_date') : undefined}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <Select
          label={t('import.field.dlcKind')}
          value={kind}
          options={['DLC', 'DDM']}
          onChange={(e) => setKind(e.target.value as 'DLC' | 'DDM')}
        />
        {error && <ActionFeedback tone="error" message={error} duration={8000} />}
      </Stack>
    </Dialog>
  );
}

function AllergenDialog({
  product,
  onClose,
  onSaved,
}: {
  product: Product;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { kilo } = useServices();
  const [chosen, setChosen] = useState<string[]>([]);
  const [none, setNone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (!kilo) return;
    try {
      await kilo.saveProductAllergens(product.id, none ? { none: true } : { allergens: chosen });
      onSaved(t('import.todo.allergens.saved', { product: product.name }));
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Dialog
      title={t('import.todo.allergens.dialog', { product: product.name })}
      confirmLabel={t('import.todo.save')}
      confirmDisabled={!none && chosen.length === 0}
      onCancel={onClose}
      onConfirm={() => void save()}
    >
      <Stack gap={3}>
        <Grid min="size-tile-w" gap={2}>
          {ALLERGENS.map((a) => (
            <Checkbox
              key={a}
              label={a}
              checked={chosen.includes(a)}
              onChange={(e) => {
                setNone(false);
                setChosen((c) => (e.target.checked ? [...c, a] : c.filter((x) => x !== a)));
              }}
            />
          ))}
        </Grid>
        <Checkbox
          label={t('import.todo.allergens.none')}
          checked={none}
          onChange={(e) => {
            setNone(e.target.checked);
            if (e.target.checked) setChosen([]);
          }}
        />
        {error && <ActionFeedback tone="error" message={error} duration={8000} />}
      </Stack>
    </Dialog>
  );
}

/** Opening stock without lot or date, and products whose allergens are not given. */
export function ToComplete({ source }: { source?: OpeningPending['source'] }) {
  const data = useKiloQuery(read);
  const [entry, setEntry] = useState<Pending | null>(null);
  const [product, setProduct] = useState<Product | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  if (!data) return null;
  const pending = data.pending.filter((p) => source === undefined || p.source === source);
  const close = (message: string) => {
    setSaved(message);
    setEntry(null);
    setProduct(null);
  };
  return (
    <Stack gap={4} data-testid="to-complete">
      <ActionFeedback message={saved ?? undefined} onDismiss={() => setSaved(null)} />
      <Panel title={t('import.todo.stock.title', { count: pending.length })}>
        {pending.length === 0 ? (
          <EmptyState icon="check" title={t('import.todo.stock.empty')}>
            {t('import.todo.stock.empty.body')}
          </EmptyState>
        ) : (
          <>
            <Text>{t('import.todo.stock.body')}</Text>
            <PagedTable
              caption={t('import.todo.stock.title', { count: pending.length })}
              columns={[
                { key: 'product', label: t('import.col.label') },
                { key: 'quantity', label: t('import.field.quantity'), num: true },
                { key: 'actions', label: '' },
              ]}
              rows={() =>
                pending.map((p) => ({
                  product: p.productName,
                  quantity: fmtQty(p.quantity, p.saleUnit),
                  actions: (
                    <Button variant="secondary" onClick={() => setEntry(p)}>
                      {t('import.todo.stock.open')}
                    </Button>
                  ),
                }))
              }
            />
          </>
        )}
      </Panel>
      <Panel title={t('import.todo.allergens.title', { count: data.unknown.length })}>
        {data.unknown.length === 0 ? (
          <EmptyState icon="check" title={t('import.todo.allergens.empty')}>
            {t('import.todo.allergens.empty.body')}
          </EmptyState>
        ) : (
          <PagedTable
            caption={t('import.todo.allergens.title', { count: data.unknown.length })}
            columns={[
              { key: 'product', label: t('import.col.label') },
              { key: 'allergens', label: t('import.field.allergens') },
              { key: 'actions', label: '' },
            ]}
            rows={() =>
              data.unknown.map((p) => ({
                product: p.name,
                allergens: t('import.allergens.unknown'),
                actions: (
                  <Button variant="secondary" onClick={() => setProduct(p)}>
                    {t('import.todo.allergens.open')}
                  </Button>
                ),
              }))
            }
          />
        )}
      </Panel>
      {entry && <StockDialog entry={entry} onClose={() => setEntry(null)} onSaved={close} />}
      {product && (
        <AllergenDialog product={product} onClose={() => setProduct(null)} onSaved={close} />
      )}
    </Stack>
  );
}
