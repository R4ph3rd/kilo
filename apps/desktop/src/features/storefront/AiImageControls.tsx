import type { AiImageJob, AiImageTarget } from '@kilo/core';
import { ActionFeedback, Badge, Banner, Button, Inline, Stack } from '@kilo/design-system';
import { useState } from 'react';
import { t } from '../../i18n';
import type { ImageStatus } from './imageStatus';
import type { AiImages } from './useAiImages';

const LOOK = {
  personal: { tone: 'neutral', icon: 'check' },
  pending: { tone: 'info', icon: 'sync' },
  error: { tone: 'danger', icon: 'alert' },
  stale: { tone: 'amber', icon: 'alert' },
  generated: { tone: 'info', icon: 'sparkles' },
  none: { tone: 'neutral', icon: 'x' },
} as const;

interface Message {
  text: string;
  tone: 'success' | 'error';
}

function useMessage() {
  const [message, setMessage] = useState<Message | null>(null);
  const [key, setKey] = useState(0);
  return {
    message,
    key,
    show: (text: string, tone: Message['tone']) => {
      setMessage({ text, tone });
      setKey((n) => n + 1);
    },
    clear: () => setMessage(null),
  };
}

/** Why no image can be requested now, or nothing. */
export function AiAvailability({ ai }: { ai: AiImages }) {
  // Unpaired is already announced by the screen.
  if (ai.problem === 'unpaired') return null;
  if (ai.problem)
    return (
      <Banner
        tone="warning"
        title={t(`ai.error.${ai.problem}`)}
        data-testid="ai-unavailable"
        action={
          <Button variant="secondary" icon="sync" onClick={() => void ai.refresh()}>
            {t('ai.retry')}
          </Button>
        }
      >
        {t('ai.offlineHint')}
      </Banner>
    );
  if (ai.status && !ai.ready)
    return (
      <Banner tone="info" title={t('ai.notReady')} data-testid="ai-unavailable">
        {t('ai.notReadyHint')}
      </Banner>
    );
  return null;
}

/** « Générer les images manquantes ». */
export function GenerateMissing({ ai }: { ai: AiImages }) {
  const [busy, setBusy] = useState(false);
  const feedback = useMessage();

  const run = async () => {
    setBusy(true);
    const r = await ai.generate({ all: 'missing' });
    setBusy(false);
    if (!r.ok) return feedback.show(t(`ai.error.${r.error}`), 'error');
    const { queued, skippedForCap } = r.value;
    if (skippedForCap > 0)
      return feedback.show(t('ai.missing.capped', { queued, skipped: skippedForCap }), 'error');
    feedback.show(t(queued === 0 ? 'ai.missing.none' : 'ai.missing.queued', { queued }), 'success');
  };

  return (
    <Inline gap={3}>
      <Button
        variant="secondary"
        icon="sparkles"
        disabled={!ai.ready || busy}
        onClick={() => void run()}
      >
        {t('ai.missing.action')}
      </Button>
      <ActionFeedback
        message={feedback.message?.text ?? ''}
        tone={feedback.message?.tone}
        triggerKey={feedback.key}
        onDismiss={feedback.clear}
      />
    </Inline>
  );
}

/** Image status of one product or basket, with « Générer » or « Régénérer ». */
export function ImageStatusCell({
  ai,
  target,
  id,
  name,
  status,
  job,
  hasGenerated,
  eligible,
}: {
  ai: AiImages;
  target: AiImageTarget;
  id: string;
  name: string;
  status: ImageStatus;
  job: AiImageJob | undefined;
  hasGenerated: boolean;
  /** Published and without a personal photo: the server accepts a request. */
  eligible: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const feedback = useMessage();

  const run = async () => {
    setBusy(true);
    const r = await ai.generate({ target, id });
    setBusy(false);
    if (r.ok) feedback.show(t('ai.requested'), 'success');
    else feedback.show(t(`ai.error.${r.error}`), 'error');
  };

  return (
    <Stack gap={2}>
      <Inline gap={2}>
        <Badge tone={LOOK[status].tone} icon={LOOK[status].icon}>
          {t(`ai.status.${status}`)}
        </Badge>
      </Inline>
      {status === 'error' && job?.error && (
        <small className="caption">{t(`ai.error.${job.error}`)}</small>
      )}
      {eligible && status !== 'pending' && (
        <Inline gap={2}>
          <Button
            variant="secondary"
            size="sm"
            icon="sparkles"
            disabled={!ai.ready || busy}
            aria-label={t(hasGenerated ? 'ai.regenerateOne' : 'ai.generateOne', { name })}
            onClick={() => void run()}
          >
            {t(hasGenerated ? 'ai.regenerate' : 'ai.generate')}
          </Button>
        </Inline>
      )}
      {feedback.message && (
        <ActionFeedback
          message={feedback.message.text}
          tone={feedback.message.tone}
          triggerKey={feedback.key}
          onDismiss={feedback.clear}
        />
      )}
    </Stack>
  );
}
