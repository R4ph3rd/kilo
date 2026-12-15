import type { CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';

export interface DlcBadgeProps extends CommonProps {
  /** Days until expiry; negative when past. */
  days: number;
  date: string;
  /** At or below this many days the badge escalates to the citrus "J-n" state. */
  threshold?: number;
}

export function DlcBadge({ days, date, threshold = 3, ...common }: DlcBadgeProps) {
  if (days < 0)
    return (
      <Badge tone="danger" icon="alert" {...common}>
        Dépassée · {date}
      </Badge>
    );
  if (days <= threshold)
    return (
      <Badge tone="citrus" icon="clock" {...common}>
        J-{days} · {date}
      </Badge>
    );
  return <Badge {...common}>{date}</Badge>;
}
