import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WebCryptoSigner, type Signer } from '@kilo/core';
import { createKilo } from '@kilo/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { CASHIER, makeRig, type Rig } from '../../test/pos';

const waitUi = { timeout: 5000 };
const now = () => new Date().toISOString();
const pause = () => new Promise((r) => setTimeout(r, 25));

// FISCAL: a duplicate prints the mentions and store header in force at the sale, not today's.
describe('faithful duplicates', () => {
  let rig: Rig;
  let signer: Signer;
  let printed: string[];

  beforeEach(async () => {
    localStorage.clear();
    rig = await makeRig();
    signer = await WebCryptoSigner.generate();
    printed = [];
    window.print = vi.fn(() => {
      printed.push(document.body.textContent ?? '');
    });
  });

  async function sellThenChangeSettings() {
    const kilo = createKilo({
      store: rig.store,
      clock: now,
      actor: 'seed',
      deviceId: rig.store.deviceId,
      role: 'manager',
      signer,
    });
    await kilo.setSetting('store.vatMention', 'MENTION-ANCIENNE');
    await pause();
    await kilo.completeSale({
      lines: [{ kind: 'unit', productId: rig.seed.lentilles, quantityMilli: 1000 }],
      payments: [{ method: 'cash', amountMicros: 2_500_000 }],
    });
    await pause();
    await kilo.setSetting('store.vatMention', 'MENTION-NOUVELLE');
  }

  const open = (printer: Rig['printer'] | null) => {
    window.location.hash = '#/returns';
    return render(
      <App
        store={rig.store}
        clock={now}
        initialUser={CASHIER}
        device={rig.store.deviceId}
        devices={{ scale: rig.scale, drawer: rig.drawer, printer }}
        drafts={rig.drafts}
        signer={signer}
      />,
    );
  };

  const duplicate = async () => {
    const user = userEvent.setup();
    await user.click((await screen.findAllByRole('row', undefined, waitUi))[1]!);
    await user.click(await screen.findByRole('button', { name: t('pos.returns.duplicate') }));
  };

  it('browser print carries the mention of the sale date', async () => {
    await sellThenChangeSettings();
    open(null);
    await duplicate();
    await waitFor(() => expect(printed).toHaveLength(1), waitUi);
    expect(printed[0]).toContain('MENTION-ANCIENNE');
    expect(printed[0]).not.toContain('MENTION-NOUVELLE');
  });

  it('goes to the hardware printer, same document, when one is present', async () => {
    await sellThenChangeSettings();
    open(rig.printer);
    await duplicate();
    await waitFor(() => expect(rig.printer.printed).toHaveLength(1), waitUi);
    const doc = rig.printer.printed[0]!;
    expect(doc.duplicate).toEqual({ copyNumber: 1 });
    expect(doc.legalMentions).toContain('MENTION-ANCIENNE');
    expect(doc.legalMentions).not.toContain('MENTION-NOUVELLE');
    expect(window.print).not.toHaveBeenCalled();
  });

  it('shows a notice when the printer is unavailable', async () => {
    await sellThenChangeSettings();
    rig.printer.available = false;
    open(rig.printer);
    await duplicate();
    expect(await screen.findByText(t('pos.print.unavailable'), undefined, waitUi)).toBeVisible();
  });
});
