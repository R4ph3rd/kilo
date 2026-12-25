import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FONT_ALLOWLIST, THEME_PRESETS } from '@kilo/design-system';
import library from '../../../../../scripts/boutique-template/prompts.fr.json';
import { SECTION_TYPES } from '../../../../store/src/site/catalogue';
import { App } from '../../App';
import { fr } from '../../i18n/fr';
import { t } from '../../i18n';
import { CLOCK, MANAGER, makeStore, renderApp } from '../../test/helpers';
import { CASHIER } from '../../test/pos';

const openGuide = async () => {
  renderApp(makeStore(), 'settings');
  const panel = await screen.findByTestId('customise-site');
  await userEvent.click(within(panel).getByRole('button', { name: t('customise.open') }));
  return panel;
};

beforeEach(() => {
  window.location.hash = '';
});

describe('Personnaliser mon site', () => {
  it('shows the six steps in order, with the command and the provisional hosting note', async () => {
    const panel = await openGuide();
    const list = within(panel).getByRole('list', { name: t('customise.steps.label') });
    const titles = within(list)
      .getAllByRole('heading', { level: 4 })
      .map((h) => h.textContent);
    expect(titles).toEqual(
      ['get', 'open', 'deploy', 'connect', 'change', 'check'].map((s) =>
        t(`customise.step.${s}.title`),
      ),
    );
    expect(panel).toHaveTextContent('node scripts/export-boutique.mjs <dossier>');
    expect(panel).toHaveTextContent('KILO_API_URL');
    expect(within(panel).getByTestId('provisional-siteHosting')).toHaveTextContent('M9');
  });

  it('renders every prompt of the library exactly once, with line breaks kept', async () => {
    await openGuide();
    for (const p of library.prompts) {
      const block = screen.getByTestId(`prompt-${p.id}`);
      expect(block).toHaveTextContent(p.title);
      expect(block).toHaveTextContent(p.when);
      expect(block.querySelector('pre')?.textContent).toBe(p.text);
    }
    expect(screen.getAllByTestId(/^prompt-/)).toHaveLength(library.prompts.length);
  });

  it('copies the exact prompt text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await openGuide();
    const block = screen.getByTestId('prompt-colors');
    await userEvent.click(within(block).getByRole('button', { name: t('customise.copy') }));
    expect(writeText).toHaveBeenCalledWith(library.prompts.find((p) => p.id === 'colors')!.text);
    expect(await within(block).findByText(t('customise.copied'))).toBeInTheDocument();
  });

  it('lists sections, presets and fonts from the storefront sources, and the rules', async () => {
    await openGuide();
    const limits = screen.getByTestId('customise-limits');
    for (const type of SECTION_TYPES) {
      expect(fr).toHaveProperty([`customise.section.${type}`]);
      expect(limits).toHaveTextContent(t(`customise.section.${type}`));
    }
    for (const { label } of Object.values(FONT_ALLOWLIST)) expect(limits).toHaveTextContent(label);
    for (const { label } of Object.values(THEME_PRESETS)) expect(limits).toHaveTextContent(label);
    expect(limits).toHaveTextContent(t('customise.rules.folder'));
    expect(limits).toHaveTextContent(t('customise.rules.logo'));
    expect(limits).toHaveTextContent(t('customise.rules.image'));
    expect(limits).toHaveTextContent('mots de 8 lettres au plus');
  });

  it('states the logo and image rules without the old square-logo rule', async () => {
    await openGuide();
    const limits = screen.getByTestId('customise-limits');
    expect(limits).toHaveTextContent('n’importe quelle proportion');
    expect(limits).toHaveTextContent('3 fois plus large que haut');
    expect(limits).toHaveTextContent(
      'Images : png, jpg, webp ou avif, jamais de svg, 1 Mo et 2400 px au plus par image.',
    );
    expect(limits).not.toHaveTextContent('carré');
  });

  it('is hidden from a cashier', async () => {
    window.location.hash = '#/settings';
    render(<App store={makeStore()} clock={CLOCK} initialUser={CASHIER} />);
    await screen.findByRole('navigation');
    expect(screen.queryByTestId('customise-site')).not.toBeInTheDocument();
  });

  it('is shown to a manager', async () => {
    renderApp(makeStore(), 'settings', undefined, MANAGER);
    expect(await screen.findByTestId('customise-site')).toBeInTheDocument();
  });
});
