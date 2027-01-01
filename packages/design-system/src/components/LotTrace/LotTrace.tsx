import { cx, type CommonProps } from '../../internal/cx';
import { Button } from '../Button/Button';
import { Icon, type IconName } from '../Icon/Icon';

export type LotEventType = 'reception' | 'fill' | 'sale' | 'loss';

export interface LotTraceEvent {
  type: LotEventType;
  label: string;
  when: string;
  qty: string;
}

export interface LotTraceProps extends CommonProps {
  lot: string;
  product: string;
  supplier: string;
  received: string;
  events: LotTraceEvent[];
  onExport?: () => void;
}

const EVENT_ICON: Record<LotEventType, IconName> = {
  reception: 'truck',
  fill: 'box',
  sale: 'tag',
  loss: 'trash',
};

export function LotTrace({
  lot,
  product,
  supplier,
  received,
  events,
  onExport,
  className,
  id,
  'data-testid': testId,
}: LotTraceProps) {
  return (
    <section data-kl="LotTrace" className={cx('kl-card', className)} id={id} data-testid={testId}>
      <header className="kl-trace__head">
        <div>
          <h3 className="heading">Lot {lot}</h3>
          <span className="caption">
            {product} · {supplier} · reçu le {received}
          </span>
        </div>
        <Button variant="secondary" icon="download" onClick={onExport}>
          Exporter
        </Button>
      </header>
      <ol className="kl-trace">
        {events.map((e, i) => (
          <li key={i} className={'is-' + e.type}>
            <span>
              <Icon name={EVENT_ICON[e.type]} size={16} />
            </span>
            <div>
              <b>{e.label}</b>
              <small>{e.when}</small>
            </div>
            <output>{e.qty}</output>
          </li>
        ))}
      </ol>
    </section>
  );
}
