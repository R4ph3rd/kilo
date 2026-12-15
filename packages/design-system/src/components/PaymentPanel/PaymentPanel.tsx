import { useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Banner } from '../Banner/Banner';
import { Button } from '../Button/Button';
import {
  centsToInput,
  centsToMicros,
  clampInput,
  eur,
  MICROS_PER_CENT,
  microsToCents,
  parseCents,
} from '../eur/eur';
import type { IconName } from '../Icon/Icon';
import { Numpad } from '../Numpad/Numpad';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';

export type PaymentMethod = 'cash' | 'card' | 'cheque';

export interface PaymentPanelProps extends CommonProps {
  /** Amount due, integer micro-euros, displayed rounded to the cent. */
  total: number;
  /** Methods offered, in order (default: cash, card, cheque). One method hides the selector. */
  methods?: PaymentMethod[];
  defaultMethod?: PaymentMethod;
  /** Numpad string. It is bounded like the keypad (9 integer digits, 2 decimals). */
  defaultReceived?: string;
  /**
   * Called with the method and the amount received, integer micro-euros. For cash it is what
   * was keyed (it may exceed the amount due, the change is received minus due); for card and
   * cheque it is the amount due. Handlers that take only the method keep working.
   */
  onValidate?: (m: PaymentMethod, receivedMicros: number) => void;
}

const ALL_METHODS: PaymentMethod[] = ['cash', 'card', 'cheque'];
const METHOD_OPTION: Record<PaymentMethod, { label: string; icon: IconName }> = {
  cash: { label: 'Espèces', icon: 'cash' },
  card: { label: 'Carte', icon: 'card' },
  cheque: { label: 'Chèque', icon: 'file-text' },
};

export function PaymentPanel({
  total,
  methods = ALL_METHODS,
  onValidate,
  defaultMethod,
  defaultReceived = '',
  className,
  id,
  'data-testid': testId,
}: PaymentPanelProps) {
  const offered = methods.length ? methods : ALL_METHODS;
  const first = offered[0] ?? 'cash';
  const [m, setM] = useState<PaymentMethod>(
    defaultMethod && offered.includes(defaultMethod) ? defaultMethod : first,
  );
  // The shown string and the parsed amount come from the same bounded string.
  const [r, setR] = useState(() => clampInput(defaultReceived));
  // Integer cents throughout: the received amount is parsed from the Numpad string.
  const rec = parseCents(r);
  const tot = microsToCents(total);
  const short = tot - rec;
  return (
    <section className={cx('kl-pay', className)} id={id} data-testid={testId}>
      <div className="kl-pay__due">
        <span className="heading">À encaisser</span>
        <output className="display-lg">{eur(total)}</output>
      </div>
      {offered.length > 1 && (
        <SegmentedControl
          block
          label="Mode de paiement"
          value={m}
          onChange={(v) => setM(v as PaymentMethod)}
          options={offered.map((v) => ({ value: v, ...METHOD_OPTION[v] }))}
        />
      )}
      {m === 'cash' && (
        <>
          <div className="kl-pay__quick">
            {[total, 20_000_000, 50_000_000].map((a, i) => (
              <Button
                key={i}
                variant="secondary"
                size="lg"
                onClick={() => setR(centsToInput(microsToCents(a)))}
              >
                {i ? eur(a) : 'Compte juste'}
              </Button>
            ))}
          </div>
          <Numpad label="Reçu" value={r} onChange={setR} />
          <div className={cx('kl-pay__change', short > 0 && 'is-short')}>
            <span>{short > 0 ? 'Reste à payer' : 'À rendre'}</span>
            <output className="title">{eur(Math.abs(short) * MICROS_PER_CENT)}</output>
          </div>
        </>
      )}
      {m === 'card' && (
        <Banner tone="info" title={`Saisissez ${eur(total)} sur le TPE`}>
          Le terminal n’est pas relié à la caisse : validez ici après l’accord affiché.
        </Banner>
      )}
      {m === 'cheque' && (
        <Banner tone="info" title={`Chèque de ${eur(total)}`}>
          Vérifiez le montant, la date et la signature avant de valider.
        </Banner>
      )}
      <Button
        variant="pay"
        size="xl"
        block
        disabled={m === 'cash' && short > 0}
        onClick={() => onValidate?.(m, m === 'cash' ? centsToMicros(rec) : centsToMicros(tot))}
      >
        {m === 'card' ? 'Paiement accepté' : m === 'cheque' ? 'Chèque reçu' : 'Valider le ticket'}
      </Button>
    </section>
  );
}
