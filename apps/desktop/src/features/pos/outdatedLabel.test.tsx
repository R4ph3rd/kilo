import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { burst } from '../../test/helpers';
import { makeRig, renderPos, type Rig } from '../../test/pos';

let rig: Rig;
let ean = '';

/** A tomato label printed at 4,00 EUR/kg for 742 g (2,97 EUR), then possibly repriced. */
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

describe('Caisse: label scanned after a price change', () => {
  it('warns on the line and charges the current price, as the register does', async () => {
    await rig.kilo.setManualPrice(rig.seed.tomates, 5_000_000);
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    burst(ean);
    const panel = within(screen.getByTestId('ticket-panel'));
    expect(await panel.findByText(t('pos.line.labelOutdated'))).toBeInTheDocument();
    expect(panel.getAllByText(/3,71/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: /^Encaisser/ }));
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await screen.findByText(/validé/);
    const [v] = await rig.kilo.queries.salesOfDay('2026-01-05');
    expect(v!.sale.lines[0]).toMatchObject({
      totalMicros: 3_710_000,
      labelPriceOutdated: true,
      ean13: ean,
    });
  });

  it('shows no warning while the label price is still the current one', async () => {
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    burst(ean);
    const panel = within(screen.getByTestId('ticket-panel'));
    expect(await panel.findByText('Tomates grappe')).toBeInTheDocument();
    expect(panel.getAllByText(/2,97/).length).toBeGreaterThan(0);
    expect(screen.queryByText(t('pos.line.labelOutdated'))).toBeNull();
  });
});
