import { Banner, Button, Inline, Stack, TextField } from '@kilo/design-system';
import { useState } from 'react';
import { useServices, type PairFailure } from '../../app/services';
import { LanHttpNotice } from '../../app/LanHttpNotice';
import { t } from '../../i18n';
import { lockoutMinutes } from '../../lib/lockout';

/** Server URL and one-time pairing code. On success the credentials are stored by the services. */
export function PairingForm({
  onPaired,
  secondary,
}: {
  onPaired?: () => void;
  /** Another action of the screen is the main one. */
  secondary?: boolean;
}) {
  const { pair } = useServices();
  const [url, setUrl] = useState('');
  const [code, setCode] = useState('');
  const [failure, setFailure] = useState<{ reason: PairFailure; waitSeconds?: number } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    const outcome = await pair(url, code);
    setBusy(false);
    if (outcome.ok) {
      setCode('');
      onPaired?.();
    } else setFailure(outcome);
  };

  return (
    <Stack gap={4}>
      <small className="caption">{t('settings.sync.pair.intro')}</small>
      {failure && (
        <Banner
          tone="danger"
          title={t(`settings.sync.pair.error.${failure.reason}`, {
            minutes: lockoutMinutes(failure.waitSeconds),
          })}
        >
          {failure.reason === 'foreign' ? t('settings.sync.pair.error.foreignBody') : undefined}
        </Banner>
      )}
      <TextField
        label={t('settings.sync.url')}
        type="url"
        inputMode="url"
        autoComplete="off"
        placeholder={t('settings.sync.urlPlaceholder')}
        value={url}
        onChange={(e) => setUrl(e.target.value)}
      />
      <LanHttpNotice url={url} />
      <TextField
        label={t('settings.sync.pair.code')}
        hint={t('settings.sync.pair.codeHint')}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void submit();
        }}
      />
      <Inline justify="end">
        <Button
          variant={secondary ? 'secondary' : 'primary'}
          icon="sync"
          disabled={busy || url.trim() === '' || code.trim() === ''}
          onClick={() => void submit()}
        >
          {busy ? t('settings.sync.pair.busy') : t('settings.sync.pair.submit')}
        </Button>
      </Inline>
    </Stack>
  );
}
