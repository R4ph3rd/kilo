import type { KeyboardEvent } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Badge, type Tone } from '../Badge/Badge';
import { Button } from '../Button/Button';
import { eur } from '../eur/eur';
import { Icon, type IconName } from '../Icon/Icon';
import { IconButton } from '../IconButton/IconButton';

export type ScaleState = 'stable' | 'settling' | 'disconnected';

export interface ScaleReadoutProps extends CommonProps {
  product: string;
  /** Weight in kg exactly as read from the scale, already formatted (never rounded here). */
  weight?: string;
  /** Weight in integer grams, displayed as kg with three decimals by exact integer division. Use instead of `weight`. */
  grams?: number;
  /** Container weight in kg, exactly as read. */
  tare?: string;
  /** Container weight in integer grams (see `grams`). */
  tareGrams?: number;
  /** Integer micro-euros. */
  pricePerKg: number;
  /** Integer micro-euros. Hidden unless the weight is stable. */
  total?: number;
  /** `stable`, `settling` (weight still moving) or `disconnected` (no reading). Wins over `stable`. */
  state?: ScaleState;
  /** Legacy switch: `false` means `settling`. */
  stable?: boolean;
  /** Action button (validation). Absent: no button is rendered. */
  onAdd?: () => void;
  /** Action button text (French default). */
  actionLabel?: string;
  /**
   * Double-click on the weight value (typed-weight entry on trial stores). When set the value
   * becomes focusable (role button, tabIndex 0) and Enter triggers it too; unset: not focusable.
   */
  onWeightDoubleClick?: () => void;
  /** Icon-only « Saisir le poids » button right next to the weight value (typed-weight entry on trial stores). Absent: no button. */
  onManualEntry?: () => void;
  /** Accessible name of the manual entry button. */
  manualEntryLabel?: string;
}

const GRAMS_PER_KG = 1000;

/** Integer grams to a kg string with three decimals, exact (no rounding): 742 gives `0,742`. */
export function formatGrams(grams: number): string {
  if (!Number.isSafeInteger(grams) || grams < 0) {
    throw new TypeError(`grams must be a non-negative integer, got ${String(grams)}`);
  }
  const rest = grams % GRAMS_PER_KG;
  return `${(grams - rest) / GRAMS_PER_KG},${String(rest).padStart(3, '0')}`;
}

const STATE_VIEW: Record<ScaleState, { tone: Tone; icon: IconName; badge: string; hint?: string }> =
  {
    stable: { tone: 'leaf', icon: 'check', badge: 'Poids stable' },
    settling: {
      tone: 'amber',
      icon: 'clock',
      badge: 'En cours de pesée',
      hint: 'Attendez que le poids se stabilise.',
    },
    disconnected: {
      tone: 'danger',
      icon: 'offline',
      badge: 'Balance déconnectée',
      hint: 'Aucune pesée reçue : vérifiez le câble et l’alimentation de la balance.',
    },
  };

export function ScaleReadout({
  product,
  weight,
  grams,
  tare,
  tareGrams,
  pricePerKg,
  total = 0,
  state,
  stable = true,
  onAdd,
  actionLabel = 'Ajouter au ticket',
  onWeightDoubleClick,
  onManualEntry,
  manualEntryLabel = 'Saisir le poids',
  className,
  id,
  'data-testid': testId,
}: ScaleReadoutProps) {
  const st: ScaleState = state ?? (stable ? 'stable' : 'settling');
  const view = STATE_VIEW[st];
  const shown = weight ?? (grams === undefined ? '' : formatGrams(grams));
  const shownTare = tare ?? (tareGrams === undefined ? '0,000' : formatGrams(tareGrams));
  return (
    <section
      className={cx('kl-scale', className)}
      id={id}
      data-testid={testId}
      data-state={st}
      aria-label="Balance"
    >
      <div className="kl-scale__head">
        <span>
          <Icon name="scale" />
          {product}
        </span>
        <Badge tone={view.tone} icon={view.icon}>
          {view.badge}
        </Badge>
      </div>
      <div className="kl-scale__reading">
        <output
          className="display-xl"
          {...(onWeightDoubleClick && {
            role: 'button',
            tabIndex: 0,
            onDoubleClick: onWeightDoubleClick,
            onKeyDown: (e: KeyboardEvent<HTMLOutputElement>) => {
              if (e.key === 'Enter') onWeightDoubleClick();
            },
          })}
        >
          {st === 'disconnected' ? '—' : shown}
          <small> kg</small>
        </output>
        {onManualEntry && (
          <IconButton
            icon="edit"
            label={manualEntryLabel}
            variant="secondary"
            onClick={onManualEntry}
          />
        )}
      </div>
      <dl>
        <div>
          <dt>Tare</dt>
          <dd>{shownTare} kg</dd>
        </div>
        <div>
          <dt>Prix au kilo</dt>
          <dd>{eur(pricePerKg)}</dd>
        </div>
        <div>
          <dt>À payer</dt>
          <dd>{st === 'stable' ? eur(total) : '—'}</dd>
        </div>
      </dl>
      {view.hint && (
        <p className="kl-scale__hint" aria-live="polite">
          {view.hint}
        </p>
      )}
      {onAdd && (
        <Button variant="pay" size="lg" block disabled={st !== 'stable'} onClick={onAdd}>
          {actionLabel}
        </Button>
      )}
    </section>
  );
}
