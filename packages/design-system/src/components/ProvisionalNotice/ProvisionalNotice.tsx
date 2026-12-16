import { useId, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { Icon } from '../Icon/Icon';

export interface ProvisionalNoticeProps extends CommonProps {
  /** Heading, already translated by the app (« Décision provisoire »). */
  title: string;
  /** One sentence describing the placeholder behaviour in force. */
  children: ReactNode;
  /** One line inline form for tight places (till warning, wizard step). */
  compact?: boolean;
  /** Optional status tag text, already translated (« en cours de validation »). */
  tag?: string;
}

/** Flags behaviour that rests on a placeholder (fiscal, security) decision. Same amber ground as a warning Banner. */
export function ProvisionalNotice({
  title,
  children,
  compact = false,
  tag,
  className,
  id,
  'data-testid': testId,
}: ProvisionalNoticeProps) {
  const titleId = useId();
  return (
    <div
      className={cx(
        'kl-banner',
        'kl-tone-amber',
        'kl-provisional',
        compact && 'kl-provisional--compact',
        className,
      )}
      id={id}
      data-testid={testId}
      data-compact={compact ? 'true' : undefined}
      role="note"
      aria-labelledby={titleId}
    >
      <Icon name="alert" size={compact ? 18 : 22} />
      {compact ? (
        <div className="kl-provisional__line">
          <strong id={titleId}>{title}</strong>
          <span>{children}</span>
          {tag && <Badge tone="amber">{tag}</Badge>}
        </div>
      ) : (
        <div>
          <strong id={titleId}>{title}</strong>
          <p>{children}</p>
          {tag && <Badge tone="amber">{tag}</Badge>}
        </div>
      )}
    </div>
  );
}
