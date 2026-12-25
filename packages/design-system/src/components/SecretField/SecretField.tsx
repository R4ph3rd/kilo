import { useEffect, useId, useRef, useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { ActionFeedback } from '../ActionFeedback/ActionFeedback';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';
import { TextField } from '../TextField/TextField';

export interface SecretFieldLabels {
  label: string;
  saved: string;
  save: string;
  cancel: string;
  replace: string;
  remove: string;
  test: string;
  testing: string;
}

const DEFAULT_LABELS: SecretFieldLabels = {
  label: 'Clé API',
  saved: 'Clé enregistrée',
  save: 'Enregistrer',
  cancel: 'Annuler',
  replace: 'Remplacer',
  remove: 'Retirer',
  test: 'Tester la clé',
  testing: 'Test en cours',
};

export interface SecretFieldProps extends CommonProps {
  /** A secret is stored. The component never receives the value itself. */
  saved: boolean;
  /** Receives the typed value (trimmed), once. The field is emptied right after. */
  onSave: (value: string) => void;
  /** « Retirer ». Ask for confirmation in the app (`Dialog`) if needed. */
  onRemove: () => void;
  /** « Tester la clé », offered only when a secret is saved. Absent: no button. */
  onTest?: () => void;
  /** A test is running: the test button is disabled and says so. */
  testing?: boolean;
  /** Save or removal in progress, or field not available: every control is disabled. */
  disabled?: boolean;
  hint?: string;
  /** Error of the last save or test, stating the way out (R-C3). */
  error?: string;
  /** Short confirmation shown next to the buttons (R-N1), for example « Clé valide ». */
  feedback?: string;
  feedbackTone?: 'success' | 'error';
  feedbackKey?: string | number;
  labels?: Partial<SecretFieldLabels>;
}

/**
 * Write-only secret (API key). Empty: a masked input and « Enregistrer ». Saved: « Clé enregistrée »
 * with « Remplacer » and « Retirer ». There is no `value` prop and no reveal control, so the stored
 * secret can never be rendered. The typed draft is dropped as soon as it is handed to `onSave`.
 */
export function SecretField({
  saved,
  onSave,
  onRemove,
  onTest,
  testing,
  disabled,
  hint,
  error,
  feedback,
  feedbackTone,
  feedbackKey,
  labels,
  className,
  id,
  'data-testid': testId,
}: SecretFieldProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const [draft, setDraft] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [wasSaved, setWasSaved] = useState(saved);
  if (wasSaved !== saved) {
    // The stored secret changed under us: forget what was being typed.
    setWasSaved(saved);
    setDraft('');
    setReplacing(false);
  }
  const editing = !saved || replacing;
  const root = useRef<HTMLDivElement>(null);
  const backToReplace = useRef(false);
  const statusId = useId();
  const errorId = useId();

  // After « Enregistrer » or « Annuler » the input disappears: put the focus back on « Remplacer ».
  useEffect(() => {
    if (!editing && backToReplace.current) {
      backToReplace.current = false;
      root.current?.querySelector<HTMLButtonElement>('[data-kl-replace]')?.focus();
    }
  }, [editing]);

  const value = draft.trim();
  const save = () => {
    if (!value || disabled) return;
    setDraft('');
    backToReplace.current = true;
    setReplacing(false);
    onSave(value);
  };
  const cancel = () => {
    setDraft('');
    backToReplace.current = true;
    setReplacing(false);
  };

  return (
    <div
      ref={root}
      className={cx('kl-secret', className)}
      id={id}
      data-testid={testId}
      // While editing the input carries the label; a named group would say it twice.
      role={editing ? undefined : 'group'}
      aria-label={editing ? undefined : l.label}
    >
      {editing ? (
        <TextField
          label={l.label}
          type="password"
          autoComplete="new-password"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus={replacing}
          hint={hint}
          error={error}
          disabled={disabled}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              save();
            }
          }}
        />
      ) : (
        <div className="kl-secret__stored">
          <span className="kl-field__label">{l.label}</span>
          <p className="kl-secret__state" id={statusId}>
            <Icon name="lock" size={20} />
            <span>{l.saved}</span>
            <span className="kl-secret__mask" aria-hidden="true">
              ••••••••
            </span>
          </p>
          {hint && <p className="kl-field__hint">{hint}</p>}
          {error && (
            <p className="kl-secret__error" id={errorId} role="alert">
              <Icon name="alert" size={16} />
              {error}
            </p>
          )}
        </div>
      )}
      <div className="kl-secret__actions">
        {editing ? (
          <>
            <Button variant="secondary" icon="check" disabled={disabled || !value} onClick={save}>
              {l.save}
            </Button>
            {saved && (
              <Button variant="ghost" disabled={disabled} onClick={cancel}>
                {l.cancel}
              </Button>
            )}
          </>
        ) : (
          <>
            {onTest && (
              <Button
                variant="secondary"
                disabled={disabled || testing}
                onClick={onTest}
                aria-describedby={error ? errorId : statusId}
              >
                {testing ? l.testing : l.test}
              </Button>
            )}
            <Button
              variant="secondary"
              icon="edit"
              disabled={disabled}
              onClick={() => setReplacing(true)}
              data-kl-replace=""
              aria-describedby={statusId}
            >
              {l.replace}
            </Button>
            <Button
              variant="danger-outline"
              disabled={disabled}
              onClick={onRemove}
              aria-describedby={statusId}
            >
              {l.remove}
            </Button>
          </>
        )}
        <ActionFeedback message={feedback} tone={feedbackTone} triggerKey={feedbackKey} />
      </div>
    </div>
  );
}
