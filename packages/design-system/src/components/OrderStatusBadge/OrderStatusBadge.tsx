import type { CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import {
  ORDER_STATUS_ICON,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONE,
  type OrderStatus,
} from './orderStatus';

export interface OrderStatusBadgeProps extends CommonProps {
  status: OrderStatus;
  /** Already translated word replacing the French default. */
  label?: string;
}

/** Status of an order: icon and word, never colour alone. */
export function OrderStatusBadge({ status, label, ...rest }: OrderStatusBadgeProps) {
  return (
    <Badge tone={ORDER_STATUS_TONE[status]} icon={ORDER_STATUS_ICON[status]} {...rest}>
      {label ?? ORDER_STATUS_LABELS[status]}
    </Badge>
  );
}
