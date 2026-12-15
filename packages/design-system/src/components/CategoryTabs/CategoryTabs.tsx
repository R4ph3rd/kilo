import { useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface CategoryTabsProps extends CommonProps {
  categories: string[];
  active?: string;
  onSelect?: (c: string) => void;
}

export function CategoryTabs({
  categories,
  active,
  onSelect,
  className,
  id,
  'data-testid': testId,
}: CategoryTabsProps) {
  const [a, setA] = useState(active ?? categories[0]);
  const [seen, setSeen] = useState(active);
  if (active !== seen) {
    setSeen(active);
    if (active !== undefined) setA(active);
  }
  return (
    <div className={cx('kl-tabs', className)} id={id} data-testid={testId} role="tablist">
      {categories.map((c) => (
        <button
          type="button"
          role="tab"
          key={c}
          aria-selected={a === c}
          onClick={() => {
            setA(c);
            onSelect?.(c);
          }}
        >
          {c}
        </button>
      ))}
    </div>
  );
}
