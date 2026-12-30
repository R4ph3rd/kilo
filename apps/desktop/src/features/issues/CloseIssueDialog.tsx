import { ActionFeedback, Dialog, Stack, Text, TextArea } from '@kilo/design-system';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { useWriteLock } from '../../lib/useWriteLock';

const NOTE_MAX = 500;

/** Asks for the note that goes with « C’est réglé ». Closing a case changes no stock. */
export function CloseIssueDialog({ issueId, onClose }: { issueId: string; onClose: () => void }) {
  const { kilo } = useServices();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const lock = useWriteLock();
  const busy = lock.locked.size > 0;
  const save = async () => {
    if (!kilo) return;
    try {
      setError(null);
      await kilo.closeIssue({ issueId, note: note.trim() });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Dialog
      title={t('issues.settle.title')}
      confirmLabel={t('issues.settle')}
      confirmDisabled={busy || note.trim() === ''}
      cancelDisabled={busy}
      // Not left while the note is being written.
      onCancel={() => lock.ref.current.size === 0 && onClose()}
      onConfirm={() => lock.run('close', save)}
    >
      <Stack gap={3}>
        <Text>{t('issues.settle.body')}</Text>
        <TextArea
          label={t('issues.settle.note')}
          required
          rows={3}
          maxLength={NOTE_MAX}
          value={note}
          disabled={busy}
          onChange={(e) => setNote(e.target.value)}
        />
        {error && <ActionFeedback tone="error" message={error} duration={8000} />}
      </Stack>
    </Dialog>
  );
}
