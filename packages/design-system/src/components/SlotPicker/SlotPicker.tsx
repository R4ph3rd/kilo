import { useId, useState, type KeyboardEvent } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export interface PickupSlotOption {
  /** Unique across all days. */
  id: string;
  /** Already formatted, for example « 10:30 ». */
  label: string;
  /** Full or past slot. */
  disabled?: boolean;
}

export interface PickupDayOption {
  id: string;
  /** Already formatted, for example « mar. 29/12 ». */
  label: string;
  disabled?: boolean;
  slots: PickupSlotOption[];
}

export interface SlotPickerLabels {
  legend: string;
  days: string;
  slots: string;
  noDays: string;
  noSlots: string;
}

const DEFAULT_LABELS: SlotPickerLabels = {
  legend: 'Créneau de retrait',
  days: 'Jour de retrait',
  slots: 'Heure de retrait',
  noDays: 'Aucun créneau disponible pour le moment.',
  noSlots: 'Aucun créneau libre ce jour : choisissez un autre jour.',
};

export interface SlotPickerProps extends CommonProps {
  days: PickupDayOption[];
  /** Selected slot id, `null` when none. */
  value: string | null;
  onChange: (slotId: string) => void;
  /** Shown day (controlled when set). Default: the day of `value`, else the first open day. */
  day?: string;
  onDayChange?: (dayId: string) => void;
  error?: string;
  labels?: Partial<SlotPickerLabels>;
}

const STEP: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/** Radiogroup keyboard: arrows, Home and End move and select among enabled options. */
function onRadioKey(e: KeyboardEvent<HTMLDivElement>) {
  const items = Array.from(
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)'),
  );
  const at = items.indexOf(e.target as HTMLButtonElement);
  if (at < 0) return;
  let next: HTMLButtonElement | undefined;
  const step = STEP[e.key];
  if (step) next = items[(at + step + items.length) % items.length];
  else if (e.key === 'Home') next = items[0];
  else if (e.key === 'End') next = items[items.length - 1];
  if (!next) return;
  e.preventDefault();
  next.focus();
  next.click();
}

/** Pickup day chips (horizontal scroller) then the time slots of that day. */
export function SlotPicker({
  days,
  value,
  onChange,
  day,
  onDayChange,
  error,
  labels,
  className,
  id,
  'data-testid': testId,
}: SlotPickerProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const errorId = useId();
  const open = (d: PickupDayOption) => !d.disabled && d.slots.some((s) => !s.disabled);
  const [inner, setInner] = useState<string | undefined>();
  const wanted = day ?? inner ?? days.find((d) => d.slots.some((s) => s.id === value))?.id;
  const current = days.find((d) => d.id === wanted) ?? days.find(open) ?? days[0];
  const slots = current?.slots ?? [];
  const free = slots.filter((s) => !s.disabled);
  // Roving tab stop: the checked option, else the first enabled one.
  const tabSlot = free.find((s) => s.id === value)?.id ?? free[0]?.id;
  return (
    <fieldset
      className={cx('kl-fieldset kl-slots', className)}
      id={id}
      data-testid={testId}
      aria-describedby={error ? errorId : undefined}
    >
      <legend className="heading">{l.legend}</legend>
      {!days.length ? (
        <p className="kl-slots__empty">{l.noDays}</p>
      ) : (
        <>
          <div
            className="kl-slots__days"
            role="radiogroup"
            aria-label={l.days}
            onKeyDown={onRadioKey}
          >
            {days.map((d) => (
              <button
                type="button"
                key={d.id}
                role="radio"
                aria-checked={d.id === current?.id}
                tabIndex={d.id === current?.id ? 0 : -1}
                disabled={d.disabled}
                className="kl-slots__day"
                onClick={() => {
                  setInner(d.id);
                  onDayChange?.(d.id);
                }}
              >
                {d.id === current?.id && <Icon name="check" size={16} />}
                {d.label}
              </button>
            ))}
          </div>
          {!free.length && <p className="kl-slots__empty">{l.noSlots}</p>}
          {slots.length > 0 && (
            <div
              className="kl-slots__grid"
              role="radiogroup"
              aria-label={l.slots}
              onKeyDown={onRadioKey}
            >
              {slots.map((s) => (
                <button
                  type="button"
                  key={s.id}
                  role="radio"
                  aria-checked={s.id === value}
                  tabIndex={s.id === tabSlot ? 0 : -1}
                  disabled={s.disabled}
                  className="kl-slots__slot"
                  onClick={() => onChange(s.id)}
                >
                  {s.id === value && <Icon name="check" size={16} />}
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {error && (
        <p id={errorId} className="kl-consent__error" role="alert">
          <Icon name="alert" size={16} />
          {error}
        </p>
      )}
    </fieldset>
  );
}
