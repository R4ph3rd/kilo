import { cx, type CommonProps } from '../../internal/cx';

export interface TickerBandProps extends CommonProps {
  /** Short words, for example `['Vrac', 'Local', 'De saison']`. */
  items: string[];
  /** Scroll speed: `slow`, `normal` (default) or `fast`. */
  speed?: 'slow' | 'normal' | 'fast';
  /** `ink` (default, dark band, reads against the hero) or `hero` (brand ground). */
  tone?: 'ink' | 'hero';
  /** Times the list repeats inside one half of the loop, so the band is always full. Default 4. */
  repeat?: number;
}

function Leaf() {
  return (
    <svg className="kl-ticker__mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M20 3C10 3 4 8 4 15c0 2 .6 3.8 1.6 5.2C7 14.5 10.5 11 15 9 11 12 9 15.5 8.6 20.4 17 20 20 13 20 3Z" />
    </svg>
  );
}

/** Continuous marquee of short words separated by a leaf mark. One accessible text, the scrolling copies are hidden from assistive tech. Pauses on hover; static under reduced motion. */
export function TickerBand({
  items,
  speed = 'normal',
  tone = 'ink',
  repeat = 4,
  className,
  id,
  'data-testid': testId,
}: TickerBandProps) {
  const half = (key: string) => (
    <ul className="kl-ticker__half" key={key}>
      {Array.from({ length: Math.max(1, repeat) }).flatMap((_, r) =>
        items.map((w, i) => (
          <li key={r + '-' + i} className="kl-ticker__item">
            <span>{w}</span>
            <Leaf />
          </li>
        )),
      )}
    </ul>
  );
  return (
    <div
      className={cx('kl-ticker', 'kl-ticker--' + tone, 'kl-ticker--' + speed, className)}
      id={id}
      data-testid={testId}
    >
      <span className="kl-sr">{items.join(', ')}</span>
      <div className="kl-ticker__track" aria-hidden="true">
        {half('a')}
        {half('b')}
      </div>
    </div>
  );
}
