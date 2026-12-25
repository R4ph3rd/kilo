import { useId, useRef, useState } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { ActionFeedback } from '../ActionFeedback/ActionFeedback';
import { Button } from '../Button/Button';
import { copyText, selectContents } from './copyText';

export interface PromptBlockLabels {
  copy: string;
  copied: string;
  failed: string;
}

const DEFAULT_LABELS: PromptBlockLabels = {
  copy: 'Copier',
  copied: 'Copié',
  failed: 'Copie impossible : le texte est sélectionné, copiez-le.',
};

export interface PromptBlockProps extends CommonProps {
  /** Name of the prompt, for example « Changer les couleurs ». */
  title: string;
  /** When to use it. */
  description?: string;
  /** Copied exactly as given, line breaks included. */
  text: string;
  /** Called after a successful copy. */
  onCopy?: () => void;
  labels?: Partial<PromptBlockLabels>;
}

/** A text to paste elsewhere (LLM prompt, command): monospace, one « Copier » button, « Copié » feedback. */
export function PromptBlock({
  title,
  description,
  text,
  onCopy,
  labels,
  className,
  id,
  'data-testid': testId,
}: PromptBlockProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const root = useRef<HTMLElement>(null);
  const body = useRef<HTMLPreElement>(null);
  const titleId = useId();
  const [result, setResult] = useState<{ ok: boolean; n: number } | null>(null);

  const copy = async () => {
    const ok = await copyText(text, root.current);
    if (!ok) selectContents(body.current);
    setResult((r) => ({ ok, n: (r?.n ?? 0) + 1 }));
    if (ok) onCopy?.();
  };

  return (
    <section
      ref={root}
      className={cx('kl-prompt', className)}
      id={id}
      data-testid={testId}
      aria-labelledby={titleId}
    >
      <div className="kl-prompt__head">
        <p className="kl-prompt__title" id={titleId}>
          {title}
        </p>
        {description && <p className="kl-prompt__desc">{description}</p>}
      </div>
      <pre className="kl-prompt__text" ref={body}>
        {text}
      </pre>
      <div className="kl-prompt__actions">
        <Button variant="secondary" icon="copy" onClick={copy} aria-describedby={titleId}>
          {l.copy}
        </Button>
        <ActionFeedback
          message={result ? (result.ok ? l.copied : l.failed) : undefined}
          tone={result && !result.ok ? 'error' : 'success'}
          triggerKey={result?.n}
        />
      </div>
    </section>
  );
}
