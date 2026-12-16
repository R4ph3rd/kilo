import { Button, IconButton, Inline, TextField } from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';

/** A generated secret: masked by default, with reveal and copy. Read-only. */
export function SecretField({
  label,
  value,
  hint,
  startRevealed = false,
}: {
  label: string;
  value: string;
  hint?: string;
  startRevealed?: boolean;
}) {
  const [revealed, setRevealed] = useState(startRevealed);
  const [copied, setCopied] = useState(false);
  const copy = () => {
    const clip = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
    if (!clip) return;
    clip
      .writeText(value)
      .then(() => setCopied(true))
      .catch(() => setCopied(false));
  };
  return (
    <Inline gap={3} align="end">
      <TextField
        label={label}
        {...(hint ? { hint } : {})}
        readOnly
        autoComplete="off"
        spellCheck={false}
        type={revealed ? 'text' : 'password'}
        value={value}
      />
      <IconButton
        icon="eye"
        variant="secondary"
        label={`${revealed ? t('installer.accounts.hide') : t('installer.accounts.reveal')} : ${label}`}
        aria-pressed={revealed}
        onClick={() => setRevealed((r) => !r)}
      />
      <Button
        variant="secondary"
        icon="copy"
        aria-label={`${t('installer.accounts.copy')} : ${label}`}
        onClick={copy}
      >
        {copied ? t('installer.accounts.copied') : t('installer.accounts.copy')}
      </Button>
    </Inline>
  );
}
