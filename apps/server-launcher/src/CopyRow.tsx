import { ActionFeedback, Button, Inline, Stack } from '@kilo/design-system';
import { useState } from 'react';
import { t } from './i18n';

/** Writes to the clipboard; false when the platform refuses. */
export async function copyText(value: string): Promise<boolean> {
  const clip = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
  if (!clip) return false;
  try {
    await clip.writeText(value);
    return true;
  } catch {
    return false;
  }
}

/** A value with its own copy button and the confirmation right under it (R-N1). */
export function CopyRow({
  value,
  doneMessage,
  testId,
  suffix,
}: {
  value: string;
  doneMessage: string;
  testId: string;
  suffix?: string;
}) {
  const [feedback, setFeedback] = useState<{ ok: boolean; n: number } | null>(null);
  const copy = async () => {
    const ok = await copyText(value);
    setFeedback((f) => ({ ok, n: (f?.n ?? 0) + 1 }));
  };
  return (
    <Stack gap={1}>
      <Inline gap={3} align="center" justify="between">
        <b className="body-lg" data-testid={`${testId}-value`}>
          {value}
          {suffix ? ` ${suffix}` : ''}
        </b>
        <Button
          variant="secondary"
          icon="copy"
          aria-label={t('launcher.copy.aria', { value })}
          data-testid={`${testId}-copy`}
          onClick={copy}
        >
          {t('launcher.copy')}
        </Button>
      </Inline>
      <ActionFeedback
        message={feedback ? (feedback.ok ? doneMessage : t('launcher.copyFailed')) : undefined}
        tone={feedback && !feedback.ok ? 'error' : 'success'}
        triggerKey={feedback?.n}
        onDismiss={() => setFeedback(null)}
      />
    </Stack>
  );
}
