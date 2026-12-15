import { useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Banner } from '../Banner/Banner';
import { Button } from '../Button/Button';
import { eur } from '../eur/eur';
import { Numpad } from '../Numpad/Numpad';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';

export type PaymentMethod = 'cash' | 'card';

export interface PaymentPanelProps extends CommonProps {
  total: number;
  defaultMethod?: PaymentMethod;
  defaultReceived?: string;
  onValidate?: (m: PaymentMethod) => void;
}

export function PaymentPanel({
  total,
  onValidate,
  defaultMethod = 'cash',
  defaultReceived = '',
  className,
  id,
  'data-testid': testId,
}: PaymentPanelProps) {
  const [m, setM] = useState<PaymentMethod>(defaultMethod);
  const [r, setR] = useState(defaultReceived);
  const rec = Math.round(parseFloat((r || '0').replace(',', '.')) * 100);
  const tot = Math.round(total * 100);
  const short = tot - rec;
  return (
    <section className={cx('kl-pay', className)} id={id} data-testid={testId}>
      <div className="kl-pay__due">
        <span className="heading">À encaisser</span>
        <output className="display-lg">{eur(total)}</output>
      </div>
      <SegmentedControl
        block
        label="Mode de paiement"
        value={m}
        onChange={(v) => setM(v as PaymentMethod)}
        options={[
          { value: 'cash', label: 'Espèces', icon: 'cash' },
          { value: 'card', label: 'Carte', icon: 'card' },
        ]}
      />
      {m === 'cash' ? (
        <>
          <div className="kl-pay__quick">
            {[total, 20, 50].map((a, i) => (
              <Button
                key={i}
                variant="secondary"
                size="lg"
                onClick={() => setR(a.toFixed(2).replace('.', ','))}
              >
                {i ? eur(a) : 'Compte juste'}
              </Button>
            ))}
          </div>
          <Numpad label="Reçu" value={r} onChange={setR} />
          <div className={cx('kl-pay__change', short > 0 && 'is-short')}>
            <span>{short > 0 ? 'Reste à payer' : 'À rendre'}</span>
            <output className="title">{eur(Math.abs(short) / 100)}</output>
          </div>
        </>
      ) : (
        <Banner tone="info" title={`Saisissez ${eur(total)} sur le TPE`}>
          Validez ici après l’accord affiché par le terminal.
        </Banner>
      )}
      <Button
        variant="pay"
        size="xl"
        block
        disabled={m === 'cash' && short > 0}
        onClick={() => onValidate?.(m)}
      >
        {m === 'card' ? 'Paiement accepté' : 'Valider le ticket'}
      </Button>
    </section>
  );
}
