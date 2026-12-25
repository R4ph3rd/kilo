import { useId, useState, type ReactElement } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { EmptyState } from '../EmptyState/EmptyState';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';

export type OrderQueueColumnId = 'incoming' | 'preparing' | 'ready';

export interface OrderQueueLabels {
  tabs: string;
  columns: Record<OrderQueueColumnId, string>;
  empty: Record<OrderQueueColumnId, { title: string; text: string }>;
}

const DEFAULT_LABELS: OrderQueueLabels = {
  tabs: 'Étapes des commandes',
  columns: { incoming: 'À accepter', preparing: 'En préparation', ready: 'Prêtes' },
  empty: {
    incoming: {
      title: 'Rien à accepter',
      text: 'Les nouvelles commandes apparaissent ici.',
    },
    preparing: {
      title: 'Rien en préparation',
      text: 'Acceptez une commande pour la préparer.',
    },
    ready: {
      title: 'Aucune commande prête',
      text: 'Les commandes prêtes attendent leur client ici.',
    },
  },
};

export interface OrderQueueProps extends CommonProps {
  /** `OrderCard`s of each column (with a `key`), in the order given: the queue never reorders. */
  incoming: ReactElement[];
  preparing: ReactElement[];
  ready: ReactElement[];
  /** `auto`: three columns from 1024px, tabs below. */
  layout?: 'auto' | 'columns' | 'tabs';
  /** Shown tab (controlled when set); ignored by the columns layout. */
  active?: OrderQueueColumnId;
  onActiveChange?: (id: OrderQueueColumnId) => void;
  labels?: Partial<OrderQueueLabels>;
}

const IDS: OrderQueueColumnId[] = ['incoming', 'preparing', 'ready'];

/** The till's order queue: À accepter, En préparation, Prêtes. */
export function OrderQueue({
  incoming,
  preparing,
  ready,
  layout = 'auto',
  active,
  onActiveChange,
  labels,
  className,
  id,
  'data-testid': testId,
}: OrderQueueProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const [inner, setInner] = useState<OrderQueueColumnId>('incoming');
  const current = active ?? inner;
  const uid = useId();
  const cards = { incoming, preparing, ready };
  return (
    <div className={cx('kl-queue', 'kl-queue--' + layout, className)} id={id} data-testid={testId}>
      {layout !== 'columns' && (
        <SegmentedControl
          className="kl-queue__tabs"
          label={l.tabs}
          block
          value={current}
          options={IDS.map((c) => ({ value: c, label: `${l.columns[c]} (${cards[c].length})` }))}
          onChange={(v) => {
            setInner(v as OrderQueueColumnId);
            onActiveChange?.(v as OrderQueueColumnId);
          }}
        />
      )}
      <div className="kl-queue__cols">
        {IDS.map((c) => (
          <section
            key={c}
            className={cx('kl-queue__col', c === current && 'is-active')}
            aria-labelledby={uid + c}
            data-column={c}
          >
            <h2 id={uid + c} className="heading kl-queue__title">
              {l.columns[c]} <span className="kl-queue__count">{cards[c].length}</span>
            </h2>
            {cards[c].length ? (
              <ul>
                {cards[c].map((card) => (
                  <li key={card.key}>{card}</li>
                ))}
              </ul>
            ) : (
              <EmptyState icon="box" title={l.empty[c].title}>
                {l.empty[c].text}
              </EmptyState>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
