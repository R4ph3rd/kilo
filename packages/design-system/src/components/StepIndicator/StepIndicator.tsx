import { cx, type CommonProps } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export interface StepIndicatorProps extends CommonProps {
  steps: string[];
  current?: number;
}

export function StepIndicator({
  steps,
  current = 0,
  className,
  id,
  'data-testid': testId,
}: StepIndicatorProps) {
  return (
    <ol className={cx('kl-steps', className)} id={id} data-testid={testId}>
      {steps.map((s, i) => (
        <li
          key={s}
          className={i < current ? 'is-done' : i === current ? 'is-current' : ''}
          aria-current={i === current ? 'step' : undefined}
        >
          <span>{i < current ? <Icon name="check" size={16} /> : i + 1}</span>
          {s}
        </li>
      ))}
    </ol>
  );
}
