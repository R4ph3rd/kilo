import { Banner, Button, Inline, Panel, Stack, TextField } from '@kilo/design-system';
import { ensureBootstrapManager, isValidPinFormat, type EventStore } from '@kilo/db';
import type { User } from '@kilo/core';
import { useState } from 'react';
import { t } from '../../i18n';
import { PinPad } from './PinPad';

/** First run, no user yet: creates the manager account (name and a PIN typed twice). */
export function BootstrapScreen({
  store,
  onCreated,
}: {
  store: EventStore;
  onCreated: (user: User | undefined) => void;
}) {
  const [name, setName] = useState('');
  const [step, setStep] = useState<'name' | 'pin' | 'confirm'>('name');
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const next = () => {
    if (step === 'name') {
      if (name.trim() === '') return setError(t('auth.bootstrap.nameRequired'));
      setError(undefined);
      setStep('pin');
    } else if (step === 'pin') {
      if (!isValidPinFormat(pin)) return setError(t('auth.bootstrap.pinFormat'));
      setError(undefined);
      setStep('confirm');
    }
  };
  const create = async () => {
    if (again !== pin) {
      setAgain('');
      return setError(t('auth.bootstrap.mismatch'));
    }
    setBusy(true);
    try {
      const user = await ensureBootstrapManager(store, { name: name.trim(), pin });
      onCreated(user);
    } catch (e) {
      setError(t('auth.bootstrap.fault', { reason: e instanceof Error ? e.message : String(e) }));
      setBusy(false);
    }
  };

  return (
    <Stack gap={6}>
      <h1 className="display-lg">{t('auth.bootstrap.title')}</h1>
      <Panel raised>
        <Stack gap={4}>
          <Banner tone="info" title={t('auth.bootstrap.intro')} />
          {error && <Banner tone="danger" title={error} />}
          {step === 'name' && (
            <>
              <TextField
                label={t('auth.bootstrap.name')}
                value={name}
                autoFocus
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && next()}
              />
              <Inline justify="end">
                <Button variant="primary" onClick={next}>
                  {t('auth.bootstrap.next')}
                </Button>
              </Inline>
            </>
          )}
          {step === 'pin' && (
            <>
              <b className="heading">{t('auth.bootstrap.pin1')}</b>
              <small className="caption">{t('auth.pin.hint')}</small>
              <PinPad value={pin} onChange={setPin} onSubmit={next} />
              <Inline justify="end">
                <Button variant="primary" onClick={next}>
                  {t('auth.bootstrap.next')}
                </Button>
              </Inline>
            </>
          )}
          {step === 'confirm' && (
            <>
              <b className="heading">{t('auth.bootstrap.pin2')}</b>
              <PinPad
                value={again}
                onChange={setAgain}
                onSubmit={() => void create()}
                label={t('auth.bootstrap.pin2')}
              />
              <Inline justify="end">
                <Button
                  variant="ghost"
                  onClick={() => {
                    setStep('pin');
                    setPin('');
                    setAgain('');
                    setError(undefined);
                  }}
                >
                  {t('auth.bootstrap.back')}
                </Button>
                <Button
                  variant="primary"
                  icon="check"
                  disabled={busy}
                  onClick={() => void create()}
                >
                  {t('auth.bootstrap.create')}
                </Button>
              </Inline>
            </>
          )}
        </Stack>
      </Panel>
    </Stack>
  );
}
