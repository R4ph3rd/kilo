import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { SOFTWARE_VERSION } from '../../app/version';
import { makeStore, renderApp } from '../../test/helpers';
import { AboutPanel } from './AboutPanel';

describe('À propos', () => {
  it('shows version, channel, build fallback, the unsigned notice and the notes address', () => {
    render(<AboutPanel build={{ date: null, commit: null }} />);
    expect(screen.getByTestId('about-version')).toHaveTextContent(SOFTWARE_VERSION);
    expect(within(screen.getByTestId('about-details')).getByText('pilote')).toBeInTheDocument();
    // no build info passed in: the safe fallback shows
    expect(screen.getByTestId('about-build')).toHaveTextContent(t('about.build.unknown'));
    expect(screen.getByTestId('provisional-about')).toHaveTextContent('APK de débogage');
    expect(screen.getByTestId('provisional-about')).toHaveTextContent('simulateur');
    expect(screen.getByTestId('about-notes')).toHaveTextContent(
      'https://github.com/R4ph3rd/kilo/releases',
    );
  });

  it('shows the injected build date and short commit', () => {
    render(<AboutPanel build={{ date: '2026-12-16', commit: 'abc1234' }} />);
    expect(screen.getByTestId('about-build')).toHaveTextContent('2026-12-16, commit abc1234');
  });

  it('shows a build instant as its Europe/Paris day', () => {
    // 23:30 UTC on 15 December is already 16 December in Paris
    render(<AboutPanel build={{ date: '2026-12-15T23:30:00.000Z', commit: 'abc1234' }} />);
    expect(screen.getByTestId('about-build')).toHaveTextContent('16/12/2026, commit abc1234');
  });

  it('copies the release notes address', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<AboutPanel />);
    await userEvent.click(screen.getByRole('button', { name: t('about.copyNotes') }));
    expect(writeText).toHaveBeenCalledWith('https://github.com/R4ph3rd/kilo/releases');
    expect(await screen.findByText(t('about.copied'))).toBeInTheDocument();
  });

  it('is part of the Réglages screen, with no role gate of its own', async () => {
    renderApp(makeStore(), 'settings');
    expect(await screen.findByTestId('about-panel')).toBeInTheDocument();
  });
});
