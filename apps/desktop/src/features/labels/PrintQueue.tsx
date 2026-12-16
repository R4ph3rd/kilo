import {
  Banner,
  Button,
  EmptyState,
  Inline,
  PrintQueueItem,
  Stack,
  formatGrams,
} from '@kilo/design-system';
import type { PrintQueueItem as QueueItem } from '@kilo/db';
import { useState } from 'react';
import { navigate } from '../../app/router';
import { useKiloQuery } from '../../app/services';
import { t } from '../../i18n';
import { labelErrorMessage } from './errors';
import { PrintHistory } from './PrintHistory';
import { useLabelPrinting } from './usePrinting';

/** A queue row. `reprintOf` is set on a reprint queued by a price change (the label to replace). */
type Item = QueueItem & { reprintOf?: string | null };

function reasonOf(item: QueueItem): string {
  const parts: string[] = [];
  if (item.netGrams !== null) parts.push(`${formatGrams(item.netGrams)} ${t('unit.kg')}`);
  if (item.printCount > 0) parts.push(t('labels.item.printCount', { count: item.printCount }));
  return parts.length > 0 ? parts.join(' · ') : t('labels.item.waiting');
}

/** The single print queue: blocked labels first, then the ones ready, then the printed ones. */
export function PrintQueue({
  canPrint,
  done,
  onDone,
}: {
  canPrint: boolean;
  /** Confirmation of the last print, owned by the screen so it survives the print sheet. */
  done: string | null;
  onDone: (message: string | null) => void;
}) {
  const items = useKiloQuery((k) => k.queries.printQueue());
  const { printJobs } = useLabelPrinting();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QueueItem | null>(null);
  if (!items) return null;
  const rows: Item[] = items;
  const toReplace = rows.filter((i) => i.reprintOf && i.status !== 'printed');
  const blocked = rows.filter((i) => i.status === 'blocked' && !i.reprintOf);
  const allReady = rows.filter((i) => i.status === 'ready');
  const ready = allReady.filter((i) => !i.reprintOf);
  const replaceReady = toReplace.filter((i) => i.status === 'ready');
  const printed = items.filter((i) => i.status === 'printed');

  const run = async (ids: string[]) => {
    setBusy(true);
    setError(null);
    onDone(null);
    try {
      const batches = await printJobs(ids);
      onDone(t('labels.queue.done', { count: batches.reduce((n, b) => n + b.copies, 0) }));
    } catch (e) {
      setError(labelErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (items.length === 0) {
    return (
      <EmptyState icon="printer" title={t('empty.labels.title')}>
        {t('empty.labels.body')}
      </EmptyState>
    );
  }
  return (
    <Stack gap={6}>
      {error && <Banner tone="danger" title={error} />}
      {done && <Banner tone="success" title={done} />}
      {toReplace.length > 0 && (
        <Stack gap={3} data-testid="queue-replace">
          <Banner tone="warning" title={t('labels.replace.notice')}>
            {t('labels.replace.noticeBody')}
          </Banner>
          <Inline justify="between" align="center">
            <h2 className="title">{t('labels.replace.title', { count: toReplace.length })}</h2>
            <Button
              variant="secondary"
              size="lg"
              icon="printer"
              disabled={!canPrint || busy || replaceReady.length === 0}
              onClick={() => void run(replaceReady.map((i) => i.id))}
            >
              {t('labels.replace.printAll', { count: replaceReady.length })}
            </Button>
          </Inline>
          {toReplace.map((i) => (
            <QueueRow
              key={i.id}
              item={i}
              canPrint={canPrint && !busy && i.status === 'ready'}
              onPrint={() => void run([i.id])}
            />
          ))}
        </Stack>
      )}
      <Inline justify="between" align="center">
        <h2 className="title">{t('labels.queue.ready', { count: ready.length })}</h2>
        <Button
          variant="primary"
          size="lg"
          icon="printer"
          disabled={!canPrint || busy || allReady.length === 0}
          onClick={() => void run(allReady.map((i) => i.id))}
        >
          {t('labels.queue.printAll', { count: allReady.length })}
        </Button>
      </Inline>
      <Stack gap={3} data-testid="queue-ready">
        {ready.map((i) => (
          <QueueRow
            key={i.id}
            item={i}
            canPrint={canPrint && !busy}
            onPrint={() => void run([i.id])}
          />
        ))}
      </Stack>

      {blocked.length > 0 && (
        <Stack gap={3} data-testid="queue-blocked">
          <h2 className="title">{t('labels.queue.blocked', { count: blocked.length })}</h2>
          <Banner
            tone="warning"
            title={t('labels.blocked.title')}
            action={
              <Button
                variant="secondary"
                iconEnd="chevron-right"
                onClick={() => navigate('prices', 'review')}
              >
                {t('labels.blocked.link')}
              </Button>
            }
          >
            {t('labels.blocked.body')}
          </Banner>
          {blocked.map((i) => (
            <QueueRow key={i.id} item={i} canPrint={false} onPrint={() => undefined} />
          ))}
        </Stack>
      )}

      {printed.length > 0 && (
        <Stack gap={3} data-testid="queue-printed">
          <h2 className="title">{t('labels.queue.printed', { count: printed.length })}</h2>
          {printed.map((i) => (
            <QueueRow
              key={i.id}
              item={i}
              canPrint={canPrint && !busy}
              onPrint={() => setHistory(i)}
            />
          ))}
        </Stack>
      )}
      {history && (
        <PrintHistory item={history} canPrint={canPrint} onClose={() => setHistory(null)} />
      )}
    </Stack>
  );
}

function QueueRow({
  item,
  canPrint,
  onPrint,
}: {
  item: QueueItem;
  canPrint: boolean;
  onPrint: () => void;
}) {
  return (
    <PrintQueueItem
      product={item.productName}
      type={t(`labels.kind.${item.kind}`)}
      reason={reasonOf(item)}
      copies={item.copies}
      copiesReadOnly
      status={item.status === 'printed' ? 'printed' : 'pending'}
      {...(item.status === 'blocked' ? { blocked: t('labels.blocked.reason') } : {})}
      {...(canPrint ? { onPrint } : {})}
      data-testid={`queue-item-${item.id}`}
    />
  );
}
