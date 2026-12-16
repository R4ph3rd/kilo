import type { PrintQueueItem } from '@kilo/db';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { PrintQueue } from './PrintQueue';

const item = (id: string, over: Partial<PrintQueueItem> & { reprintOf?: string }) =>
  ({
    id,
    kind: 'weighed',
    productId: 'p1',
    productName: 'Tomates grappe',
    lotId: 'lot1',
    templateId: 'tpl',
    priceSnapshotId: 's1',
    copies: 1,
    netGrams: 742,
    status: 'ready',
    reason: null,
    queuedAt: null,
    printCount: 0,
    ...over,
  }) as PrintQueueItem;

let items: PrintQueueItem[] = [];
vi.mock('../../app/services', () => ({
  useKiloQuery: () => items,
  useServices: () => ({ kilo: null, devices: {} }),
}));
vi.mock('./usePrinting', () => ({
  useLabelPrinting: () => ({ printJobs: vi.fn(async () => []) }),
}));

describe('Étiquettes: labels to replace', () => {
  it('groups the reprints queued by a price change with their count and a notice', () => {
    items = [
      item('a', { reprintOf: 'old1' }),
      item('b', { reprintOf: 'old2' }),
      item('c', {}),
      item('old1', { status: 'printed', printCount: 1 }),
    ];
    render(<PrintQueue canPrint done={null} onDone={() => undefined} />);
    const group = within(screen.getByTestId('queue-replace'));
    expect(group.getByText(t('labels.replace.title', { count: 2 }))).toBeInTheDocument();
    expect(group.getByText(t('labels.replace.notice'))).toBeInTheDocument();
    expect(group.getByTestId('queue-item-a')).toBeInTheDocument();
    expect(group.getByTestId('queue-item-b')).toBeInTheDocument();
    expect(group.queryByTestId('queue-item-c')).toBeNull();
    // The other queue keeps the plain label and the printed one stays in its own group.
    expect(within(screen.getByTestId('queue-ready')).getByTestId('queue-item-c')).toBeVisible();
    expect(
      within(screen.getByTestId('queue-printed')).getByTestId('queue-item-old1'),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: t('labels.replace.printAll', { count: 2 }) }),
    ).toBeEnabled();
  });

  it('shows no group and no notice without reprints', () => {
    items = [item('c', {})];
    render(<PrintQueue canPrint done={null} onDone={() => undefined} />);
    expect(screen.queryByTestId('queue-replace')).toBeNull();
    expect(screen.queryByText(t('labels.replace.notice'))).toBeNull();
  });
});
