import { beforeEach, describe, expect, it } from 'vitest';
import { makeRig, type Rig } from '../../test/pos';
import { findPrintedLabel } from './printedLabel';

let rig: Rig;
let ean = '';

beforeEach(async () => {
  rig = await makeRig();
  await rig.kilo.assignItemCode(rig.seed.tomates, '12345');
  const s = await rig.kilo.state();
  const lotId = [...s.lots.values()].find((l) => l.productId === rig.seed.tomates)!.id;
  const job = await rig.kilo.queueWeighedLabel({
    productId: rig.seed.tomates,
    lotId,
    netGrams: 742,
  });
  await rig.kilo.printLabels([job.id]);
  ean = (await rig.kilo.queries.printRecords(job.id))[0]!.document!.ean13!;
});

describe('findPrintedLabel (real db)', () => {
  it('maps the printed net weight and price to pay', async () => {
    expect(await findPrintedLabel(rig.kilo, ean, rig.seed.tomates)).toEqual({
      netGrams: 742,
      priceToPayMicros: 2_970_000,
    });
  });

  it('is null for another product or an unknown EAN', async () => {
    expect(await findPrintedLabel(rig.kilo, ean, rig.seed.riz)).toBeNull();
    expect(await findPrintedLabel(rig.kilo, '2000000000008', rig.seed.tomates)).toBeNull();
  });
});
