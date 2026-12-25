import { useState, type FormEvent } from 'react';
import { Banner, Button, Panel, Stack, TextField } from '@kilo/design-system';
import { t } from '../i18n';
import { apiMessage, PASSWORD_MAX, PASSWORD_MIN } from '../lib/checkout';
import { ApiError, type OrderApi } from '../lib/orders';

type Errors = { current?: string; next?: string };

/** « Changer mon mot de passe ». `onExpired` when the session ended meanwhile. */
export function PasswordForm({ api, onExpired }: { api: OrderApi; onExpired: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;
    const found: Errors = {};
    if (!current) found.current = t('password.errorCurrent');
    if (next.length < PASSWORD_MIN || next.length > PASSWORD_MAX)
      found.next = t('auth.errorPassword');
    setErrors(found);
    setError(undefined);
    setDone(false);
    if (Object.keys(found).length > 0) return;
    setLoading(true);
    try {
      await api.changePassword({ currentPassword: current, newPassword: next });
      setCurrent('');
      setNext('');
      setDone(true);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onExpired();
      // 403: the session stays valid, only the current password is wrong.
      else if (e instanceof ApiError && e.code === 'invalid_credentials')
        setErrors({ current: t('password.wrongCurrent') });
      else setError(apiMessage(e));
    }
    setLoading(false);
  };

  return (
    <Panel title={t('password.title')}>
      <form noValidate onSubmit={(e) => void submit(e)} data-testid="password-form">
        <Stack gap={3}>
          {done && (
            <Banner tone="success" title={t('password.done')}>
              {t('password.doneText')}
            </Banner>
          )}
          {error && (
            <Banner tone="danger" title={t('password.failed')}>
              {error}
            </Banner>
          )}
          <TextField
            label={t('password.current')}
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            error={errors.current}
          />
          <TextField
            label={t('password.new')}
            type="password"
            autoComplete="new-password"
            hint={t('auth.passwordHint')}
            value={next}
            onChange={(e) => setNext(e.target.value)}
            error={errors.next}
          />
          <Button type="submit" variant="secondary" loading={loading}>
            {t('password.submit')}
          </Button>
        </Stack>
      </form>
    </Panel>
  );
}
