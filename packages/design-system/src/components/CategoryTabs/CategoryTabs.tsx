import { useRef, useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { useSlidingPill } from '../../internal/useSlidingPill';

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
  const ref = useRef<HTMLDivElement>(null);
  useSlidingPill(ref, 'button[aria-selected=true]', [a, categories.length]);
  return (
    <div
      ref={ref}
      className={cx('kl-tabs kl-slide', className)}
      id={id}
      data-testid={testId}
      role="tablist"
    >
      <span className="kl-slide__pill" aria-hidden="true" />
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
