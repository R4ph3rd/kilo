import { useId, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';

export interface ReadyStateProps extends CommonProps {
  /** For example « Tout est prêt ». Rendered as the page heading. */
  title: string;
  /** One or two sentences. */
  children: ReactNode;
  /** The one primary action, for example « Ouvrir la caisse ». Focused on appearance. */
  actionLabel: string;
  onAction: () => void;
  /** While the action runs: the button cannot be pressed twice. */
  actionDisabled?: boolean;
  /** Extra facts under the text, for example where backups are written. */
  details?: ReactNode;
}

/** Full-screen success: big check, title, text, one primary action. */
export function ReadyState({
  title,
  children,
  actionLabel,
  onAction,
  actionDisabled,
  details,
  className,
  id,
  'data-testid': testId,
}: ReadyStateProps) {
  const auto = useId();
  const titleId = auto + 't';
  const textId = auto + 'x';
  return (
    <section
      className={cx('kl-ready', className)}
      id={id}
      data-testid={testId}
      aria-labelledby={titleId}
    >
      <span className="kl-ready__check" aria-hidden="true">
        <Icon name="check" size={72} />
      </span>
      <h1 className="kl-ready__title" id={titleId}>
        {title}
      </h1>
      <div className="kl-ready__text" id={textId}>
        {children}
      </div>
      {details && <div className="kl-ready__details">{details}</div>}
      <Button
        size="xl"
        onClick={onAction}
        disabled={actionDisabled}
        autoFocus
        aria-describedby={`${titleId} ${textId}`}
      >
        {actionLabel}
      </Button>
    </section>
  );
}
