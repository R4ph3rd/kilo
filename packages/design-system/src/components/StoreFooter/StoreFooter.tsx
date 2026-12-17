import { useId, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export interface OpeningHours {
  /** « Lundi au vendredi » */
  days: string;
  /** « 8 h 30 - 19 h 30 » or « Fermé » */
  hours: string;
}

export interface StoreFooterLabels {
  address: string;
  hours: string;
  pickup: string;
}

const DEFAULT_LABELS: StoreFooterLabels = {
  address: 'Adresse',
  hours: "Horaires d'ouverture",
  pickup: 'Retrait en magasin',
};

export interface StoreFooterProps extends CommonProps {
  name: string;
  /** One string per address line. */
  address: string[];
  hours: OpeningHours[];
  /** How to collect an order. */
  pickupInfo?: ReactNode;
  /** Legal links slot (mentions légales, CGV...). */
  links?: ReactNode;
  labels?: Partial<StoreFooterLabels>;
}

/** Store address, opening hours, pickup information and legal links. */
export function StoreFooter({
  name,
  address,
  hours,
  pickupInfo,
  links,
  labels,
  className,
  id,
  'data-testid': testId,
}: StoreFooterProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const uid = useId();
  return (
    <footer className={cx('kl-sf', className)} id={id} data-testid={testId}>
      <div className="kl-sf__grid">
        <section className="kl-sf__col" aria-labelledby={`${uid}-addr`}>
          <h2 className="kl-sf__title" id={`${uid}-addr`}>
            <Icon name="map-pin" size={20} />
            <span>{l.address}</span>
          </h2>
          <p className="kl-sf__strong">{name}</p>
          {address.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>
        <section className="kl-sf__col" aria-labelledby={`${uid}-hours`}>
          <h2 className="kl-sf__title" id={`${uid}-hours`}>
            <Icon name="clock" size={20} />
            <span>{l.hours}</span>
          </h2>
          <dl className="kl-sf__hours">
            {hours.map((h) => (
              <div key={h.days}>
                <dt>{h.days}</dt>
                <dd>{h.hours}</dd>
              </div>
            ))}
          </dl>
        </section>
        {pickupInfo && (
          <section className="kl-sf__col" aria-labelledby={`${uid}-pickup`}>
            <h2 className="kl-sf__title" id={`${uid}-pickup`}>
              <Icon name="box" size={20} />
              <span>{l.pickup}</span>
            </h2>
            <div>{pickupInfo}</div>
          </section>
        )}
      </div>
      {links && <div className="kl-sf__links">{links}</div>}
    </footer>
  );
}
