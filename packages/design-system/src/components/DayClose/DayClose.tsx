import { useState, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Banner, type BannerTone } from '../Banner/Banner';
import { Button } from '../Button/Button';
import { DataTable } from '../DataTable/DataTable';
import {
  assertMicros,
  centsToInput,
  centsToMicros,
  clampInput,
  eur,
  microsToCents,
  parseCents,
} from '../eur/eur';
import { Numpad } from '../Numpad/Numpad';

export interface DayCloseVatRow {
  /** Rate label, already formatted (for example `5,5 %`). */
  rate: string;
  /** Taxable base excl. VAT, integer micro-euros. */
  base: number;
  /** VAT amount, integer micro-euros. */
  tax: number;
}

export interface DayCloseProps extends CommonProps {
  date: string;
  /** Ticket count (a plain integer, not money). */
  sales: number;
  /** One row per payment method, amounts in integer micro-euros. */
  lines: [string, number][];
  /** One row per VAT rate. Omit to hide the VAT block. */
  vat?: DayCloseVatRow[];
  /** Expected cash, integer micro-euros. */
  expected: number;
  /** Counted cash, integer micro-euros. */
  counted: number;
  /**
   * Shows a keypad to enter the counted cash. Called with integer micro-euros (whole cents)
   * on each key. `counted` is the value displayed and compared: the app stores it and passes it back.
   */
  onCountedChange?: (micros: number) => void;
  /** From this absolute gap (integer micro-euros) the banner is `danger` instead of `warning`. Default 5,00 €. */
  gapDangerAt?: number;
  /** Renders the « Clôturer la journée » button. Omit when the Z is not due yet or the day is already closed: no button is shown. */
  onClose?: () => void;
}

/** Default gap from which the severity becomes danger: 5,00 €. */
export const DEFAULT_GAP_DANGER_AT = 5_000_000;

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="kl-stack">
      <h4 className="label">{title}</h4>
      {children}
    </section>
  );
}

export function DayClose({
  date,
  sales,
  lines,
  vat,
  expected,
  counted,
  onCountedChange,
  gapDangerAt = DEFAULT_GAP_DANGER_AT,
  onClose,
  className,
  id,
  'data-testid': testId,
}: DayCloseProps) {
  const [entry, setEntry] = useState(() =>
    counted > 0 ? centsToInput(microsToCents(counted)) : '',
  );
  // F3: the gap is computed from the displayed (cent-rounded) amounts, so two equal amounts
  // never come with a non-zero gap.
  const expectedCents = microsToCents(assertMicros(expected));
  const countedCents = microsToCents(assertMicros(counted));
  const gapCents = countedCents - expectedCents;
  const gap = centsToMicros(gapCents);
  const absGap = gapCents < 0 ? -gapCents : gapCents;
  const severe = absGap >= microsToCents(gapDangerAt);
  const tone: BannerTone = gapCents === 0 ? 'success' : severe ? 'danger' : 'warning';
  const title =
    gapCents === 0
      ? 'Aucun écart de caisse'
      : `${severe ? 'Écart de caisse important' : 'Écart de caisse'} : ${eur(gap)}`;
  const vatTax = (vat ?? []).reduce((s, v) => s + microsToCents(v.tax), 0);
  const vatBase = (vat ?? []).reduce((s, v) => s + microsToCents(v.base), 0);
  return (
    <section data-kl="DayClose" className={cx('kl-card', className)} id={id} data-testid={testId}>
      <h3 className="heading">Clôture journalière (Z) · {date}</h3>
      <Block title="Paiements par mode">
        <dl className="kl-kv">
          {lines.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{eur(v)}</dd>
            </div>
          ))}
          <div className="is-total">
            <dt>{sales} tickets</dt>
            <dd>{eur(centsToMicros(lines.reduce((s, l) => s + microsToCents(l[1]), 0)))}</dd>
          </div>
        </dl>
      </Block>
      {vat && vat.length > 0 && (
        <Block title="TVA par taux">
          <DataTable
            columns={[
              { key: 'rate', label: 'Taux' },
              { key: 'base', label: 'Base HT', num: true },
              { key: 'tax', label: 'TVA', num: true },
            ]}
            rows={[
              ...vat.map((v) => ({ rate: v.rate, base: eur(v.base), tax: eur(v.tax) })),
              { rate: 'Total', base: eur(centsToMicros(vatBase)), tax: eur(centsToMicros(vatTax)) },
            ]}
          />
        </Block>
      )}
      <Block title="Espèces en caisse">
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
        {onCountedChange && (
          <Numpad
            label="Espèces comptées"
            value={entry}
            onChange={(v) => {
              const bounded = clampInput(v);
              setEntry(bounded);
              onCountedChange(centsToMicros(parseCents(bounded)));
            }}
          />
        )}
      </Block>
      <Banner tone={tone} title={title}>
        {gapCents !== 0 &&
          (gapCents < 0
            ? 'Il manque de l’espèce en caisse. Recomptez avant de clôturer.'
            : 'Il y a plus d’espèces que prévu. Recomptez avant de clôturer.')}
      </Banner>
      {onClose && (
        <Button size="lg" block icon="lock" onClick={onClose}>
          Clôturer la journée
        </Button>
      )}
    </section>
  );
}
