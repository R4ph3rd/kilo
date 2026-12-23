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
import { Grid } from '../Grid/Grid';
import { Numpad } from '../Numpad/Numpad';

export interface DayCloseVatRow {
  /** Rate label, already formatted (for example `5,5 %`). */
  rate: string;
  /** Taxable base excl. VAT, integer micro-euros. */
  base: number;
  /** VAT amount, integer micro-euros. */
  tax: number;
}

/** Copy of the component. Defaults are French. Placeholders: `{date}`, `{count}`, `{gap}`. */
export interface DayCloseLabels {
  /** Heading, `{date}`. */
  title: string;
  payments: string;
  method: string;
  amount: string;
  /** Total row of the payments table, `{count}`. */
  tickets: string;
  vat: string;
  rate: string;
  base: string;
  tax: string;
  total: string;
  cash: string;
  cashColumn: string;
  expected: string;
  counted: string;
  gapNone: string;
  /** `{gap}` is the signed amount. */
  gapSome: string;
  gapSevere: string;
  gapShort: string;
  gapOver: string;
  close: string;
}

export const DEFAULT_DAY_CLOSE_LABELS: DayCloseLabels = {
  title: 'Clôture journalière (Z) · {date}',
  payments: 'Paiements par mode',
  method: 'Mode',
  amount: 'Montant',
  tickets: '{count} tickets',
  vat: 'TVA par taux',
  rate: 'Taux',
  base: 'Base HT',
  tax: 'TVA',
  total: 'Total',
  cash: 'Espèces en caisse',
  cashColumn: 'Espèces',
  expected: 'Espèces attendues',
  counted: 'Espèces comptées',
  gapNone: 'Aucun écart de caisse',
  gapSome: 'Écart de caisse : {gap}',
  gapSevere: 'Écart de caisse important : {gap}',
  gapShort: 'Il manque de l’espèce en caisse. Recomptez avant de clôturer.',
  gapOver: 'Il y a plus d’espèces que prévu. Recomptez avant de clôturer.',
  close: 'Clôturer la journée',
};

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));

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
  /**
   * `stack` (default): blocks and keypad in one column. `split`: figures (payments, VAT, cash) on the left and the keypad on the right,
   * stacked below `size-ticket-w` per column when the container is narrow (no media query). The gap banner and the close button always span the width.
   */
  layout?: 'stack' | 'split';
  /** Overrides the copy (i18n). Missing keys keep the French defaults. */
  labels?: Partial<DayCloseLabels>;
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
  layout = 'stack',
  labels,
  className,
  id,
  'data-testid': testId,
}: DayCloseProps) {
  const L = { ...DEFAULT_DAY_CLOSE_LABELS, ...labels };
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
    gapCents === 0 ? L.gapNone : fill(severe ? L.gapSevere : L.gapSome, { gap: eur(gap) });
  const vatTax = (vat ?? []).reduce((s, v) => s + microsToCents(v.tax), 0);
  const vatBase = (vat ?? []).reduce((s, v) => s + microsToCents(v.base), 0);
  const split = layout === 'split';
  const pad = onCountedChange && (
    <Numpad
      label={L.counted}
      value={entry}
      onChange={(v) => {
        const bounded = clampInput(v);
        setEntry(bounded);
        onCountedChange(centsToMicros(parseCents(bounded)));
      }}
    />
  );
  const figures = (
    <>
      <Block title={L.payments}>
        <DataTable
          columns={[
            { key: 'k', label: L.method },
            { key: 'v', label: L.amount, num: true },
          ]}
          rows={[
            ...lines.map(([k, v]) => ({ k, v: eur(v) })),
            {
              k: fill(L.tickets, { count: sales }),
              v: eur(centsToMicros(lines.reduce((s, l) => s + microsToCents(l[1]), 0))),
            },
          ]}
        />
      </Block>
      {vat && vat.length > 0 && (
        <Block title={L.vat}>
          <DataTable
            columns={[
              { key: 'rate', label: L.rate },
              { key: 'base', label: L.base, num: true },
              { key: 'tax', label: L.tax, num: true },
            ]}
            rows={[
              ...vat.map((v) => ({ rate: v.rate, base: eur(v.base), tax: eur(v.tax) })),
              { rate: L.total, base: eur(centsToMicros(vatBase)), tax: eur(centsToMicros(vatTax)) },
            ]}
          />
        </Block>
      )}
      <Block title={L.cash}>
        <DataTable
          columns={[
            { key: 'k', label: L.cashColumn },
            { key: 'v', label: L.amount, num: true },
          ]}
          rows={[
            { k: L.expected, v: eur(expected) },
            { k: L.counted, v: eur(counted) },
          ]}
        />
        {!split && pad}
      </Block>
    </>
  );
  return (
    <section
      className={cx('kl-card', 'kl-dayclose', className)}
      id={id}
      data-testid={testId}
      data-layout={layout}
    >
      <h3 className="heading">{fill(L.title, { date })}</h3>
      {split ? (
        <Grid min="size-ticket-w" gap={8}>
          <div className="kl-stack">{figures}</div>
          {pad}
        </Grid>
      ) : (
        figures
      )}
      <Banner tone={tone} title={title}>
        {gapCents !== 0 && (gapCents < 0 ? L.gapShort : L.gapOver)}
      </Banner>
      {onClose && (
        <Button size="lg" block icon="lock" onClick={onClose}>
          {L.close}
        </Button>
      )}
    </section>
  );
}
