import type { FormEvent, ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Banner } from '../Banner/Banner';
import { Button } from '../Button/Button';
import { Icon } from '../Icon/Icon';

export interface CheckoutFormLabels {
  payNote: string;
  submitting: string;
  errorTitle: string;
}

const DEFAULT_LABELS: CheckoutFormLabels = {
  payNote: 'Paiement au retrait en magasin',
  submitting: 'Envoi de la commande…',
  errorTitle: 'Commande non envoyée',
};

export interface CheckoutFormProps extends CommonProps {
  /** Blocks of the form, in order: `CheckoutContact`, `SlotPicker`, `ConsentField`. */
  children: ReactNode;
  /** The one primary action, naming the act (« Commander »). */
  submitLabel: string;
  onSubmit: () => void;
  /** Request in flight: the button is busy and cannot be pressed twice. */
  loading?: boolean;
  /** Disables every control of the blocks (native `fieldset`) and the submit button. */
  disabled?: boolean;
  /** Failure of the last attempt: the fact and the way out. */
  error?: string;
  labels?: Partial<CheckoutFormLabels>;
}

/** Checkout form frame: blocks, error banner, payment note and submit button. */
export function CheckoutForm({
  children,
  submitLabel,
  onSubmit,
  loading,
  disabled,
  error,
  labels,
  className,
  id,
  'data-testid': testId,
}: CheckoutFormProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!loading && !disabled) onSubmit();
  };
  return (
    <form
      className={cx('kl-checkout', className)}
      id={id}
      data-testid={testId}
      noValidate
      onSubmit={submit}
    >
      <fieldset className="kl-checkout__fields" disabled={disabled}>
        {children}
      </fieldset>
      {error && (
        <Banner tone="danger" title={l.errorTitle}>
          {error}
        </Banner>
      )}
      <p className="kl-checkout__pay">
        <Icon name="cash" size={20} />
        {l.payNote}
      </p>
      <Button type="submit" size="lg" block loading={loading} disabled={disabled}>
        {loading ? l.submitting : submitLabel}
      </Button>
    </form>
  );
}
