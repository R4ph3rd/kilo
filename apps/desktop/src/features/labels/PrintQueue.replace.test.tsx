import type { Kilo } from '@kilo/db';
import { render, screen, waitFor, within } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { makeRig, type Rig } from '../../test/pos';
import { PrintQueue } from './PrintQueue';

let kiloRef: Kilo;
vi.mock('../../app/services', () => ({
  useKiloQuery: <T,>(read: (k: Kilo) => Promise<T>) => {
    const [v, setV] = useState<T>();
    useEffect(() => {
      void read(kiloRef).then(setV);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return v;
  },
  useServices: () => ({ kilo: kiloRef, devices: {} }),
}));
vi.mock('./usePrinting', () => ({
  useLabelPrinting: () => ({ printJobs: vi.fn(async () => []) }),
}));

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig();
  kiloRef = rig.kilo;
  await rig.kilo.assignItemCode(rig.seed.tomates, '12345');
});

async function lotId() {
  const s = await rig.kilo.state();
  return [...s.lots.values()].find((l) => l.productId === rig.seed.tomates)!.id;
}

describe('Étiquettes: labels to replace (real db)', () => {
  it('groups the reprint queued by a price change, not the plain job', async () => {
    const lot = await lotId();
    const old = await rig.kilo.queueWeighedLabel({
      productId: rig.seed.tomates,
      lotId: lot,
      netGrams: 742,
    });
    await rig.kilo.printLabels([old.id]);
    const plain = await rig.kilo.queueWeighedLabel({
      productId: rig.seed.tomates,
      lotId: lot,
      netGrams: 300,
    });
    await rig.kilo.setManualPrice(rig.seed.tomates, 5_000_000);
    const q = await rig.kilo.queries.printQueue();
    const reprint = q.find((j) => j.reprintOf === old.id)!;
    expect(reprint).toBeDefined();

    render(<PrintQueue canPrint done={null} onDone={() => undefined} />);
    const group = within(await screen.findByTestId('queue-replace'));
    expect(group.getByText(t('labels.replace.title', { count: 1 }))).toBeInTheDocument();
    expect(group.getByTestId(`queue-item-${reprint.id}`)).toBeInTheDocument();
    expect(group.queryByTestId(`queue-item-${plain.id}`)).toBeNull();
    expect(
      within(screen.getByTestId('queue-ready')).getByTestId(`queue-item-${plain.id}`),
    ).toBeVisible();
    expect(
      within(screen.getByTestId('queue-printed')).getByTestId(`queue-item-${old.id}`),
    ).toBeVisible();
  });

  it('shows no group without a reprint', async () => {
    await rig.kilo.queueWeighedLabel({
      productId: rig.seed.tomates,
      lotId: await lotId(),
      netGrams: 300,
    });
    render(<PrintQueue canPrint done={null} onDone={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('queue-ready')).toBeInTheDocument());
    expect(screen.queryByTestId('queue-replace')).toBeNull();
  });
});
