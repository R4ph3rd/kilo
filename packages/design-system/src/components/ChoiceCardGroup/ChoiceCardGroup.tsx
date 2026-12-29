import { useId, useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon, type IconName } from '../Icon/Icon';

export interface ChoiceCardOption {
  value: string;
  /** Short name of the choice, for example « Magasin vide ». */
  title: string;
  /** One line saying what it gives. */
  description?: string;
  icon?: IconName;
  disabled?: boolean;
}

export interface ChoiceCardGroupProps extends CommonProps {
  /** Question asked, the accessible name of the group (already translated). */
  label: string;
  /** Keeps `label` as the accessible name but hides it (the screen title already asks). */
  hideLabel?: boolean;
  options: ChoiceCardOption[];
  /** Controlled selection. `null`: nothing selected. */
  value?: string | null;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Name of the native radios. Generated when absent. */
  name?: string;
  disabled?: boolean;
}

/**
 * Big touch cards, one choice among a few. Native radios: Tab enters the group, the arrows move the
 * selection, Space selects.
 */
export function ChoiceCardGroup({
  label,
  hideLabel,
  options,
  value,
  defaultValue,
  onChange,
  name,
  disabled,
  className,
  id,
  'data-testid': testId,
}: ChoiceCardGroupProps) {
  const auto = useId();
  const [own, setOwn] = useState<string | null>(defaultValue ?? null);
  const current = value !== undefined ? value : own;
  return (
    <fieldset
      className={cx('kl-choices', className)}
      id={id}
      data-testid={testId}
      role="radiogroup"
      aria-labelledby={auto + 'l'}
      disabled={disabled}
    >
      <legend id={auto + 'l'} className={hideLabel ? 'kl-sr' : 'kl-choices__label'}>
        {label}
      </legend>
      <div className="kl-choices__list">
        {options.map((o, i) => {
          const selected = current === o.value;
          const off = disabled || o.disabled;
          const titleId = `${auto}t${i}`;
          const descId = `${auto}d${i}`;
          return (
            <label
              key={o.value}
              className={cx('kl-choice', selected && 'is-selected', off && 'is-disabled')}
            >
              <input
                type="radio"
                className="kl-choice__input"
                name={name ?? auto}
                value={o.value}
                checked={selected}
                disabled={off}
                aria-labelledby={titleId}
                aria-describedby={o.description ? descId : undefined}
                onChange={() => {
                  setOwn(o.value);
                  onChange?.(o.value);
                }}
              />
              <span className="kl-choice__mark" aria-hidden="true">
                {selected && <Icon name="check" size={20} />}
              </span>
              {o.icon && (
                <span className="kl-choice__icon" aria-hidden="true">
                  <Icon name={o.icon} size={32} />
                </span>
              )}
              <span id={titleId} className="kl-choice__title">
                {o.title}
              </span>
              {o.description && (
                <span id={descId} className="kl-choice__desc">
                  {o.description}
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
