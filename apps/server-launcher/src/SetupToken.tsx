import { ActionFeedback, Button, IconButton, Inline, Stack, TextField } from '@kilo/design-system';
import { useState } from 'react';
import { copyText } from './CopyRow';
import { t } from './i18n';

/** The setup token: masked by default, with show/hide and copy. Never logged, never stored. */
export function SetupToken({ token }: { token: string }) {
  const [shown, setShown] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; n: number } | null>(null);
  const copy = async () => {
    const ok = await copyText(token);
    setFeedback((f) => ({ ok, n: (f?.n ?? 0) + 1 }));
  };
  return (
    <Stack gap={1}>
      <Inline gap={3} align="end" wrap={false}>
        <TextField
          label={t('launcher.token.label')}
          readOnly
          autoComplete="off"
          spellCheck={false}
          type={shown ? 'text' : 'password'}
          value={token}
          data-testid="token-field"
        />
        <IconButton
          icon="eye"
          variant="secondary"
          label={shown ? t('launcher.token.hide') : t('launcher.token.show')}
          aria-pressed={shown}
          data-testid="token-toggle"
          onClick={() => setShown((s) => !s)}
        />
        <Button
          variant="secondary"
          icon="copy"
          aria-label={`${t('launcher.copy')} : ${t('launcher.token.label')}`}
          data-testid="token-copy"
          onClick={copy}
        >
          {t('launcher.copy')}
        </Button>
      </Inline>
      <ActionFeedback
        message={
          feedback
            ? feedback.ok
              ? t('launcher.copied.token')
              : t('launcher.copyFailed')
            : undefined
        }
        tone={feedback && !feedback.ok ? 'error' : 'success'}
        triggerKey={feedback?.n}
        onDismiss={() => setFeedback(null)}
      />
    </Stack>
  );
}
