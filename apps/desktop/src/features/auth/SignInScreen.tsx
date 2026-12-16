import { Banner, Button, Grid, Inline, Panel, Stack } from '@kilo/design-system';
import { signInById, type UserRecord } from '@kilo/db';
import type { User } from '@kilo/core';
import { useEffect, useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { PinPad } from './PinPad';

export const LOCK_AFTER = 5;
export const LOCK_MS = 30_000;

/**
 * User list as large buttons, then the PIN. After five wrong PINs the screen locks for 30 s
 * (UI-side only; the PIN hash check itself is in packages/db).
 */
export function SignInScreen({
  users,
  onSignedIn,
}: {
  users: UserRecord[];
  onSignedIn: (user: User) => void;
}) {
  const { recordFailedPin } = useServices();
  const [selected, setSelected] = useState<string | null>(users.length === 1 ? users[0]!.id : null);
  const [pin, setPin] = useState('');
  const [failures, setFailures] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const locked = lockedUntil > now;

  useEffect(() => {
    if (lockedUntil <= Date.now()) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [lockedUntil]);
  const user = users.find((u) => u.id === selected);
  const submit = async () => {
    if (!user || locked || busy || pin === '') return;
    setBusy(true);
    const result = await signInById(users, user.id, pin);
    setBusy(false);
    setPin('');
    if (result.ok) return onSignedIn(result.user);
    // JET: the failure and the user, never the PIN.
    void recordFailedPin(user.id);
    const n = failures + 1;
    if (n < LOCK_AFTER) setFailures(n);
    else {
      setFailures(0);
      const at = Date.now();
      setNow(at);
      setLockedUntil(at + LOCK_MS);
    }
  };

  const seconds = Math.max(1, Math.ceil((lockedUntil - now) / 1000));
  return (
    <Stack gap={6}>
      <h1 className="display-lg">{t('auth.signin.title')}</h1>
      <Grid min="size-ticket-w" gap={6}>
        <Panel raised title={t('auth.signin.users')}>
          <Stack gap={3} data-testid="user-list">
            {users.map((u) => (
              <Button
                key={u.id}
                size="xl"
                block
                variant={u.id === selected ? 'secondary' : 'ghost'}
                icon={u.id === selected ? 'check' : undefined}
                aria-pressed={u.id === selected}
                onClick={() => {
                  setSelected(u.id);
                  setPin('');
                }}
              >
                {u.name} · {t(`auth.role.${u.role}`)}
              </Button>
            ))}
          </Stack>
        </Panel>
        <Panel raised>
          <Stack gap={4}>
            {locked ? (
              <Banner tone="warning" title={t('auth.signin.locked')}>
                {t('auth.signin.lockedBody', { seconds })}
              </Banner>
            ) : failures > 0 ? (
              <Banner tone="danger" title={t('auth.signin.invalid')}>
                {t('auth.signin.invalidBody', { left: LOCK_AFTER - failures })}
              </Banner>
            ) : (
              <small className="caption">{user ? user.name : t('auth.signin.pickUser')}</small>
            )}
            <PinPad
              key={selected ?? ''}
              value={pin}
              onChange={setPin}
              onSubmit={() => void submit()}
            />
            <Inline justify="end">
              <Button
                variant="primary"
                icon="log-in"
                disabled={!user || locked || busy || pin.length < 4}
                onClick={() => void submit()}
              >
                {t('auth.signin.submit')}
              </Button>
            </Inline>
          </Stack>
        </Panel>
      </Grid>
    </Stack>
  );
}
