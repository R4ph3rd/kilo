import { useId, useState, type DragEvent } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Icon } from '../Icon/Icon';

export interface FileFieldProps extends CommonProps {
  label: string;
  /** Same syntax as the native attribute: `image/*`, `image/png,image/jpeg`, `.pdf`. */
  accept?: string;
  /** Called with the chosen or dropped files (dropped files not matching `accept` are ignored). */
  onFiles: (files: File[]) => void;
  hint?: string;
  error?: string;
  /** Upload in progress: the field is locked and shows `busyLabel`. */
  busy?: boolean;
  disabled?: boolean;
  multiple?: boolean;
  /** Native `capture`: a phone opens the rear (`environment`) or front (`user`) camera directly. Pair with `accept="image/*"`. */
  capture?: 'environment' | 'user';
  /** Default « Choisir un fichier ». */
  buttonLabel?: string;
  /** Default « Envoi en cours… ». */
  busyLabel?: string;
  /** Default « ou déposez-le ici ». */
  dropLabel?: string;
}

function matches(file: File, accept?: string): boolean {
  if (!accept) return true;
  const name = file.name.toLowerCase();
  return accept
    .split(',')
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean)
    .some((a) =>
      a.startsWith('.')
        ? name.endsWith(a)
        : a.endsWith('/*')
          ? file.type.toLowerCase().startsWith(a.slice(0, -1))
          : file.type.toLowerCase() === a,
    );
}

/** File picker: a button (native input, visually hidden but focusable) and a drop zone. */
export function FileField({
  label,
  accept,
  onFiles,
  hint,
  error,
  busy,
  disabled,
  multiple,
  capture,
  buttonLabel = 'Choisir un fichier',
  busyLabel = 'Envoi en cours…',
  dropLabel = 'ou déposez-le ici',
  className,
  id,
  'data-testid': testId,
}: FileFieldProps) {
  const auto = useId();
  const i = id || auto;
  const [over, setOver] = useState(false);
  const locked = !!disabled || !!busy;
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (locked) return;
    const files = Array.from(e.dataTransfer.files).filter((f) => matches(f, accept));
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };
  return (
    <div className={cx('kl-field', 'kl-file', error && 'is-error', className)} data-testid={testId}>
      <span className="kl-field__label" id={i + 'l'}>
        {label}
      </span>
      <div
        className={cx('kl-file__zone', over && !locked && 'is-over', locked && 'is-locked')}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        <input
          id={i}
          type="file"
          className="kl-sr kl-file__input"
          accept={accept}
          multiple={multiple}
          capture={capture}
          disabled={locked}
          aria-labelledby={i + 'l'}
          aria-describedby={error || hint ? i + 'h' : undefined}
          aria-invalid={!!error}
          aria-busy={busy || undefined}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            if (files.length) onFiles(files);
          }}
        />
        <label htmlFor={i} className="kl-btn kl-btn--secondary kl-btn--md kl-file__btn">
          <Icon name="upload" size={20} />
          <span>{busy ? busyLabel : buttonLabel}</span>
        </label>
        {!busy && <span className="kl-file__drop">{dropLabel}</span>}
      </div>
      {(error || hint) && (
        <p id={i + 'h'} className="kl-field__hint">
          {error && <Icon name="alert" size={16} />}
          {error || hint}
        </p>
      )}
    </div>
  );
}
