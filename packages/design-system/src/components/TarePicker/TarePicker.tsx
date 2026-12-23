import { useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { TextField } from '../TextField/TextField';

export interface TareContainer {
  id: string;
  label: string;
  tare: string;
}

/** Ids of the built-in options: `none` is the id the app gives its « Sans contenant » container. */
export const TARE_NONE = 'none';
export const TARE_BAG_KRAFT = 'bag-kraft';
export const TARE_BAG_PLASTIC = 'bag-plastic';

export interface TareBags {
  /** Tare of a kraft bag in integer grams (from store settings). Absent: no kraft option. */
  kraftGrams?: number;
  /** Tare of a plastic bag in integer grams. Absent: no plastic option. */
  plasticGrams?: number;
}

export interface TarePickerLabels {
  kraft: string;
  plastic: string;
  /** Tare text of a bag, for example `20 g`. */
  tareOf: (grams: number) => string;
}

export interface TypedTare {
  label: string;
  /** Text as typed (French comma). */
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** Default kg. */
  suffix?: string;
}

export interface TarePickerProps extends CommonProps {
  containers: TareContainer[];
  value?: string;
  onChange?: (id: string) => void;
  /** Kraft and plastic bag options, placed right after the container with id `none` (or first). Selecting one calls `onChange` with `bag-kraft` or `bag-plastic`. */
  bags?: TareBags;
  labels?: Partial<TarePickerLabels>;
  /** Free tare entry under the options, exactly as wide as the picker (and the ScaleReadout). */
  typedTare?: TypedTare;
}

const DEFAULT_LABELS: TarePickerLabels = {
  kraft: 'Sac kraft',
  plastic: 'Sac plastique',
  tareOf: (g) => `${g} g`,
};

export function TarePicker({
  containers,
  value,
  onChange,
  bags,
  labels,
  typedTare,
  className,
  id,
  'data-testid': testId,
}: TarePickerProps) {
  const [v, setV] = useState(value ?? containers[0]?.id);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value !== undefined) setV(value);
  }
  const l = { ...DEFAULT_LABELS, ...labels };
  const bagOptions: TareContainer[] = [];
  if (bags?.kraftGrams !== undefined)
    bagOptions.push({ id: TARE_BAG_KRAFT, label: l.kraft, tare: l.tareOf(bags.kraftGrams) });
  if (bags?.plasticGrams !== undefined)
    bagOptions.push({ id: TARE_BAG_PLASTIC, label: l.plastic, tare: l.tareOf(bags.plasticGrams) });
  const at = containers[0]?.id === TARE_NONE ? 1 : 0;
  const all = [...containers.slice(0, at), ...bagOptions, ...containers.slice(at)];
  return (
    <div className={cx('kl-tare', className)} id={id} data-testid={testId}>
      <div className="kl-tare__options" role="radiogroup" aria-label="Contenant">
        {all.map((c) => (
          <button
            type="button"
            role="radio"
            aria-checked={v === c.id}
            key={c.id}
            onClick={() => {
              setV(c.id);
              onChange?.(c.id);
            }}
          >
            <b>{c.label}</b>
            <small>{c.tare}</small>
          </button>
        ))}
      </div>
      {typedTare && (
        <TextField
          label={typedTare.label}
          suffix={typedTare.suffix ?? 'kg'}
          inputMode="decimal"
          value={typedTare.value}
          error={typedTare.error}
          onChange={(e) => typedTare.onChange(e.target.value)}
        />
      )}
    </div>
  );
}
