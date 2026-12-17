import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import '../../test/helpers';
import { createSetupApi, SetupApiError, type InstallerFetch } from './api';
import { InstallerScreen } from './InstallerScreen';

const waitUi = { timeout: 5000 };
const okFetch = () =>
  vi.fn<InstallerFetch>(async () => ({
    status: 200,
    json: async () => ({ configured: false, version: '1', setupTokenRequired: true }),
  }));

async function submit(fetchFn: InstallerFetch, url: string) {
  render(<InstallerScreen fetch={fetchFn} />);
  fireEvent.change(screen.getByLabelText(t('installer.welcome.url')), { target: { value: url } });
  fireEvent.change(screen.getByLabelText(t('installer.welcome.token')), {
    target: { value: 'tok-123' },
  });
  const next = screen.getByRole('button', { name: t('installer.next') });
  await waitFor(() => expect(next).toBeEnabled(), waitUi);
  fireEvent.click(next);
}

beforeEach(() => localStorage.clear());

describe('installer address guard (M6-6)', () => {
  it('refuses public http at the address step, with no request', async () => {
    const fetchFn = okFetch();
    await submit(fetchFn, 'http://kilo.example:3000');
    expect(await screen.findByText(t('installer.error.insecure'), undefined, waitUi)).toBeVisible();
    expect(fetchFn).not.toHaveBeenCalled();
    expect(screen.queryByText(t('installer.db.title'))).toBeNull();
  });

  it.each(['//kilo.example:3000', '\\\\kilo.example:3000', 'kilo.example:3000', '   '])(
    'refuses %j at the address step with no request',
    async (url) => {
      const fetchFn = okFetch();
      render(<InstallerScreen fetch={fetchFn} />);
      fireEvent.change(screen.getByLabelText(t('installer.welcome.url')), {
        target: { value: url },
      });
      fireEvent.change(screen.getByLabelText(t('installer.welcome.token')), {
        target: { value: 'tok-123' },
      });
      const next = screen.getByRole('button', { name: t('installer.next') });
      if (!(next as HTMLButtonElement).disabled) fireEvent.click(next);
      const refused =
        url.trim() === '' ? null : await screen.findByRole('alert', undefined, waitUi);
      if (refused) expect(refused).toHaveTextContent(/Adresse (invalide|non sécurisée)/);
      expect(fetchFn).not.toHaveBeenCalled();
      expect(screen.queryByText(t('installer.db.title'))).toBeNull();
    },
  );

  it.each(['http://10.1.2.3:3000', 'http://localhost:3000', 'https://kilo.example'])(
    'accepts %s',
    async (url) => {
      const fetchFn = okFetch();
      await submit(fetchFn, url);
      expect(await screen.findByText(t('installer.db.title'), undefined, waitUi)).toBeVisible();
      expect(fetchFn).toHaveBeenCalled();
    },
  );

  it('the API client refuses public http by itself, before any request', async () => {
    const fetchFn = okFetch();
    const api = createSetupApi('http://kilo.example:3000', 'tok', fetchFn);
    await expect(api.status()).rejects.toMatchObject({ kind: 'insecure' });
    await expect(api.precheck({ adminUrl: 'postgres://x' })).rejects.toBeInstanceOf(SetupApiError);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it.each(['//kilo.example:3000', '\\\\kilo.example:3000', 'kilo.example:3000', ''])(
    'the API client refuses %j before any request',
    async (url) => {
      const fetchFn = okFetch();
      const api = createSetupApi(url, 'tok', fetchFn);
      await expect(api.status()).rejects.toMatchObject({
        kind: url === 'kilo.example:3000' ? 'insecure' : 'badUrl',
      });
      await expect(api.precheck({ adminUrl: 'postgres://x' })).rejects.toBeInstanceOf(
        SetupApiError,
      );
      expect(fetchFn).not.toHaveBeenCalled();
    },
  );

  it('the message lists the allowed cases in plain French', () => {
    for (const k of ['installer.error.insecure', 'settings.sync.pair.error.insecure'] as const) {
      expect(t(k)).toMatch(/https/);
      expect(t(k)).toMatch(/\.local/);
      expect(t(k)).toMatch(/sans point/);
    }
  });
});
