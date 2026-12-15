import type { CommonProps } from '../../internal/cx';
import { Banner } from '../Banner/Banner';
import { eur, parseCents } from '../eur/eur';
import { Dialog } from '../Dialog/Dialog';
import { Numpad } from '../Numpad/Numpad';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';

export type DiscountMode = 'percent' | 'amount';

export interface DiscountDialogProps extends CommonProps {
  mode: DiscountMode;
  /** Numpad string with the French comma, for example `10` or `2,50`. */
  value: string;
  onModeChange: (mode: DiscountMode) => void;
  onValueChange: (value: string) => void;
  /** Discount that results from the entry, integer micro-euros, computed by the app. */
  preview?: number;
  /** Why the entry is refused (for example « Remise maximale : 30 % »). Blocks confirmation. */
  error?: string;
  /** Render without the scrim (documentation or embedding). */
  inline?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
}

/** Discount on the open ticket: percent or amount. Presentational: the app computes `preview`. */
export function DiscountDialog({
  mode,
  value,
  onModeChange,
  onValueChange,
  preview,
  error,
  inline,
  onConfirm,
  onCancel,
  className,
  id,
  'data-testid': testId,
}: DiscountDialogProps) {
  const empty = parseCents(value) === 0;
  return (
    <Dialog
      title="Remise sur le ticket"
      confirmLabel={
        preview !== undefined && !empty ? `Appliquer −${eur(preview)}` : 'Appliquer la remise'
      }
      confirmDisabled={empty || Boolean(error)}
      inline={inline}
      onConfirm={onConfirm}
      onCancel={onCancel}
      className={className}
      id={id}
      data-testid={testId}
    >
      <div className="kl-stack">
        <SegmentedControl
          block
          label="Type de remise"
          value={mode}
          onChange={(v) => onModeChange(v as DiscountMode)}
          options={[
            { value: 'percent', label: 'Pourcentage', icon: 'percent' },
            { value: 'amount', label: 'Montant', icon: 'cash' },
          ]}
        />
        <Numpad
          label={mode === 'percent' ? 'Remise en pourcentage' : 'Remise en euros'}
          unit={mode === 'percent' ? '%' : '€'}
          maxIntegerDigits={mode === 'percent' ? 3 : undefined}
          value={value}
          onChange={onValueChange}
        />
        {error && <Banner tone="danger" title={error} />}
        {!error && preview !== undefined && !empty && (
          <p className="kl-discount__preview" aria-live="polite">
            Remise appliquée : −{eur(preview)}
          </p>
        )}
      </div>
    </Dialog>
  );
}
