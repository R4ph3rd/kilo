import type { CommonProps } from '../../internal/cx';
import { Badge, type Tone } from '../Badge/Badge';
import type { IconName } from '../Icon/Icon';

export type Reason = 'top' | 'new' | 'expiring';

export interface ReasonTagProps extends CommonProps {
  reason: Reason;
}

const REASONS: Record<Reason, [Tone, IconName, string]> = {
  top: ['blush', 'trend', 'Top ventes'],
  new: ['leaf', 'sparkles', 'Nouvel arrivage'],
  expiring: ['citrus', 'clock', 'À écouler'],
};

export function ReasonTag({ reason, ...common }: ReasonTagProps) {
  const [t, i, l] = REASONS[reason];
  return (
    <Badge tone={t} icon={i} {...common}>
      {l}
    </Badge>
  );
}
