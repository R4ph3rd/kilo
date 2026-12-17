import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import '../../test/helpers';
import * as api from './api';
import { InstallerScreen } from './InstallerScreen';

vi.mock('./api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./api')>();
  return { ...actual, createSetupApi: vi.fn(actual.createSetupApi) };
});

beforeEach(() => {
  localStorage.clear();
  vi.mocked(api.createSetupApi).mockClear();
});

/** The screen guard on its own: the API client is never even built for a refused address. */
describe('installer screen guard (independent of the API guard)', () => {
  it.each([
    ['http://kilo.example:3000', 'installer.error.insecure'],
    ['//kilo.example:3000', 'installer.error.badUrl'],
    ['\\\\kilo.example:3000', 'installer.error.badUrl'],
  ] as const)('%s is refused before any API call', async (url, key) => {
    const fetchFn = vi.fn();
    render(<InstallerScreen fetch={fetchFn} />);
    fireEvent.change(screen.getByLabelText(t('installer.welcome.url')), { target: { value: url } });
    fireEvent.change(screen.getByLabelText(t('installer.welcome.token')), {
      target: { value: 'tok-123' },
    });
    fireEvent.click(screen.getByRole('button', { name: t('installer.next') }));
    expect(await screen.findByText(t(key))).toBeVisible();
    expect(api.createSetupApi).not.toHaveBeenCalled();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
