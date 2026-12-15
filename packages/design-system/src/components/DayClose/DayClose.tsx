import { cx, type CommonProps } from '../../internal/cx';
import { Banner } from '../Banner/Banner';
import { Button } from '../Button/Button';
import { eur } from '../eur/eur';

export interface DayCloseProps extends CommonProps {
  date: string;
  sales: number;
  lines: [string, number][];
  expected: number;
  counted: number;
  onClose?: () => void;
}

export function DayClose({
  date,
  sales,
  lines,
  expected,
  counted,
  onClose,
  className,
  id,
  'data-testid': testId,
}: DayCloseProps) {
  const gap = Math.round((counted - expected) * 100) / 100;
  return (
    <section className={cx('kl-card', className)} id={id} data-testid={testId}>
      <h3 className="heading">Clôture journalière (Z) · {date}</h3>
      <dl className="kl-kv">
        {lines.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{eur(v)}</dd>
          </div>
        ))}
        <div className="is-total">
          <dt>{sales} tickets</dt>
          <dd>{eur(lines.reduce((s, l) => s + l[1], 0))}</dd>
        </div>
      </dl>
      <dl className="kl-kv">
        <div>
          <dt>Espèces attendues</dt>
          <dd>{eur(expected)}</dd>
        </div>
        <div>
          <dt>Espèces comptées</dt>
          <dd>{eur(counted)}</dd>
        </div>
      </dl>
      <Banner
        tone={gap === 0 ? 'success' : 'warning'}
        title={gap === 0 ? 'Aucun écart de caisse' : `Écart de caisse : ${eur(gap)}`}
      />
      <Button size="lg" block icon="lock" onClick={onClose}>
        Clôturer la journée
      </Button>
    </section>
  );
}
