import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface KeyValueItem {
  key: string;
  label: string;
  value: ReactNode;
  /** Total style: ink color, larger and bold. */
  emphasis?: boolean;
}

export interface KeyValueListProps extends CommonProps {
  items: KeyValueItem[];
  /** Tighter row spacing for dense panels. */
  density?: 'default' | 'compact';
}

/** Label and value pairs as a semantic description list. Presentational. */
export function KeyValueList({
  items,
  density = 'default',
  className,
  id,
  'data-testid': testId,
}: KeyValueListProps) {
  return (
    <dl
      className={cx('kl-kv', density === 'compact' && 'kl-kv--compact', className)}
      id={id}
      data-testid={testId}
    >
      {items.map(({ key, label, value, emphasis }) => (
        <div key={key} className={cx(emphasis && 'is-total')}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
