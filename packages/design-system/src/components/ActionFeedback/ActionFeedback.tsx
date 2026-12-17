import { useEffect, useState, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export interface ActionFeedbackProps extends CommonProps {
  /** Message to show (already translated, for example « Prix enregistré »). Empty or null: nothing shown. */
  message?: ReactNode;
  /** `success` (leaf, check icon) or `error` (danger, alert icon). Default success. */
  tone?: 'success' | 'error';
  /** Visible time in milliseconds. Default 2500. */
  duration?: number;
  /**
   * Change it to replay the same message (for example a counter incremented on each save).
   * Without it, the timer restarts only when `message` changes.
   */
  triggerKey?: string | number;
  /** Called once the message has disappeared, so the app can clear its own state. */
  onDismiss?: () => void;
  /**
   * Overlay: the message is taken out of the flow and anchored under the nearest positioned
   * ancestor (give the action wrapper `position: relative`), so nothing around it moves.
   * Default: the space of one line is always reserved, so nothing jumps either.
   */
  overlay?: boolean;
}

/**
 * Short confirmation of a user action, shown next to or under the control that triggered it and
 * dismissed on its own. The live region is always mounted, so screen readers announce the text.
 * The global `Toast` stays for system events (rule R-N1).
 */
export function ActionFeedback({
  message,
  tone = 'success',
  duration = 2500,
  triggerKey,
  onDismiss,
  overlay,
  className,
  id,
  'data-testid': testId,
}: ActionFeedbackProps) {
  const has = message !== undefined && message !== null && message !== false && message !== '';
  const [gone, setGone] = useState<{ message: ReactNode; key?: string | number } | null>(null);
  // Forget a finished message once the app has cleared it, so the same text can show again.
  if (!has && gone) setGone(null);
  const shown = has && !(gone && gone.message === message && gone.key === triggerKey);
  useEffect(() => {
    if (!has) return;
    const t = setTimeout(() => {
      setGone({ message, key: triggerKey });
      onDismiss?.();
    }, duration);
    return () => clearTimeout(t);
    // onDismiss is intentionally not a dependency: a new closure must not restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [has, message, triggerKey, duration]);
  const error = tone === 'error';
  return (
    <span
      className={cx(
        'kl-feedback',
        overlay && 'kl-feedback--overlay',
        error ? 'kl-feedback--error' : 'kl-feedback--success',
        className,
      )}
      id={id}
      data-testid={testId}
      role={error ? 'alert' : 'status'}
    >
      {shown && (
        <>
          <Icon name={error ? 'alert' : 'check'} size={16} />
          <span>{message}</span>
        </>
      )}
    </span>
  );
}
