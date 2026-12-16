import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import type { KeyPairStore } from '../app/signer';
import { t } from '../i18n';
import { burst, MANAGER, makeStore, renderApp } from '../test/helpers';
import { makeRig, renderPos, type Rig } from '../test/pos';

const waitUi = { timeout: 5000 };

function expectNotice(id: string, text: string) {
  const el = screen.getByTestId(`provisional-${id}`);
  expect(el).toHaveTextContent(t('provisional.title'));
  expect(el).toHaveTextContent(t('provisional.tag'));
  expect(el).toHaveTextContent(text);
  return el;
}

describe('provisional decisions are flagged where they apply', () => {
  let rig: Rig;
  beforeEach(async () => {
    rig = await makeRig();
  });

  it('Conformité: closure rules (F1) and archives (F6)', async () => {
    renderPos(rig, 'compliance');
    await screen.findByTestId('closures-panel');
    const closures = within(screen.getByTestId('closures-panel'));
    expect(closures.getByTestId('provisional-f1')).toBeInTheDocument();
    expectNotice('f1', t('provisional.f1'));
    const archives = within(await screen.findByTestId('archives-panel'));
    expect(archives.getByTestId('provisional-f6')).toBeInTheDocument();
    expectNotice('f6', 'rien n’est jamais supprimé');
  });

  it('Réglages: store setup (F12)', async () => {
    renderPos(rig, 'settings');
    const setup = await screen.findByTestId('store-setup');
    expect(within(setup).getByTestId('provisional-f12')).toBeInTheDocument();
    expectNotice('f12', 'Seul le nom du magasin bloque les ventes');
  });

  it('Conformité: key replacement dialog (F4)', async () => {
    const keys: KeyPairStore = {
      load: async () => {
        throw new Error('unreadable');
      },
      save: async () => {},
    };
    const user = userEvent.setup();
    window.location.hash = '#/compliance';
    render(
      <App store={rig.store} initialUser={MANAGER} keyStore={keys} device={rig.store.deviceId} />,
    );
    await user.click(
      await screen.findByRole('button', { name: t('compliance.signer.createTitle') }, waitUi),
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByTestId('provisional-f4')).toBeInTheDocument();
    expectNotice('f4', 'une seule confirmation');
  });

  it('Caisse: compact notice only with an outdated label (F11)', async () => {
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    expect(screen.queryByTestId('provisional-f11')).toBeNull();

    await rig.kilo.assignItemCode(rig.seed.tomates, '12345');
    const s = await rig.kilo.state();
    const lotId = [...s.lots.values()].find((l) => l.productId === rig.seed.tomates)!.id;
    const job = await rig.kilo.queueWeighedLabel({
      productId: rig.seed.tomates,
      lotId,
      netGrams: 742,
    });
    await rig.kilo.printLabels([job.id]);
    const ean = (await rig.kilo.queries.printRecords(job.id))[0]!.document!.ean13!;
    await rig.kilo.setManualPrice(rig.seed.tomates, 5_000_000);
    burst(ean);
    await within(screen.getByTestId('ticket-panel')).findByText(t('pos.line.labelOutdated'));
    const notice = await screen.findByTestId('provisional-f11');
    expect(notice).toHaveAttribute('data-compact', 'true');
    expect(notice).toHaveTextContent(t('provisional.f11'));
  });

  it('no trial badge on an ordinary store', async () => {
    renderApp(makeStore(), 'settings');
    await screen.findByTestId('store-setup');
    expect(screen.queryByTestId('trial-badge')).toBeNull();
  });
});
