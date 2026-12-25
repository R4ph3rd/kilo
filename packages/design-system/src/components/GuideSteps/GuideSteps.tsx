import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

export interface GuideStep {
  /** Stable React key. Default: the title. */
  id?: string;
  title: string;
  /** Instructions of the step: `Text`, `PromptBlock`, `Button`... */
  children?: ReactNode;
}

export interface GuideStepsProps extends CommonProps {
  steps: GuideStep[];
  /** Accessible name of the list. */
  label: string;
  /** Heading level of the step titles. Default 3. */
  level?: 2 | 3 | 4;
}

/**
 * Numbered instructions read one after the other, each with its own content. For the position in a
 * form or a wizard use `StepIndicator`.
 */
export function GuideSteps({
  steps,
  label,
  level = 3,
  className,
  id,
  'data-testid': testId,
}: GuideStepsProps) {
  const Heading = `h${level}` as const;
  return (
    // role="list": Safari drops the list semantics of an unstyled list.
    <ol
      className={cx('kl-guide', className)}
      id={id}
      data-testid={testId}
      aria-label={label}
      role="list"
    >
      {steps.map((step, i) => (
        <li key={step.id ?? step.title} className="kl-guide__step">
          <span className="kl-guide__num" aria-hidden="true">
            {i + 1}
          </span>
          <div className="kl-guide__main">
            <Heading className="kl-guide__title">{step.title}</Heading>
            {step.children && <div className="kl-guide__body">{step.children}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}
