import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';

/** Storefront categories that have an illustration (also the fallback when a product has no photo). */
export type StoreCategory =
  | 'fruits'
  | 'legumes'
  | 'vrac-sucre'
  | 'vrac-sale'
  | 'epicerie'
  | 'boissons'
  | 'cremerie'
  | 'hygiene'
  | 'autre';

export const storeCategories: readonly StoreCategory[] = [
  'fruits',
  'legumes',
  'vrac-sucre',
  'vrac-sale',
  'epicerie',
  'boissons',
  'cremerie',
  'hygiene',
  'autre',
];

export interface CategoryIllustrationProps extends CommonProps {
  category: StoreCategory;
  /** Accessible name. Without it the illustration is decorative (aria-hidden). */
  label?: string;
}

/**
 * Drawings use the classes a (main), b (second), c (third), s (surface) and l (outline stroke).
 * Their colours come from the category palette set in storefront.css, so both themes work.
 */
const DRAWINGS: Record<StoreCategory, ReactNode> = {
  fruits: (
    <>
      <circle className="a" cx="64" cy="70" r="26" />
      <circle className="a" cx="88" cy="70" r="26" />
      <path className="l" d="M76 46c1-9 6-15 12-18" />
      <ellipse className="c" cx="92" cy="30" rx="11" ry="5" transform="rotate(-28 92 30)" />
      <circle className="b" cx="122" cy="86" r="17" />
      <path className="l" d="M114 80c3-3 7-4 11-3" />
      <circle className="c" cx="38" cy="92" r="10" />
    </>
  ),
  legumes: (
    <>
      <path className="b sb" d="M40 100 78 44q5-7 12-3 6 5 1 12z" />
      <ellipse className="a" cx="86" cy="36" rx="5" ry="14" transform="rotate(-20 86 36)" />
      <ellipse className="a" cx="96" cy="40" rx="5" ry="13" transform="rotate(25 96 40)" />
      <circle className="a" cx="116" cy="66" r="14" />
      <circle className="a" cx="130" cy="74" r="12" />
      <circle className="a" cx="106" cy="76" r="12" />
      <rect className="c" x="115" y="80" width="10" height="22" rx="4" />
      <circle className="s" cx="46" cy="38" r="3" />
      <circle className="s" cx="30" cy="62" r="2" />
    </>
  ),
  'vrac-sucre': (
    <>
      <rect className="s" x="44" y="34" width="72" height="72" rx="14" />
      <rect className="b" x="50" y="22" width="60" height="14" rx="6" />
      <circle className="a" cx="66" cy="90" r="9" />
      <circle className="b" cx="86" cy="94" r="9" />
      <circle className="c" cx="102" cy="88" r="8" />
      <circle className="c" cx="74" cy="72" r="8" />
      <circle className="a" cx="94" cy="74" r="8" />
      <circle className="b" cx="62" cy="60" r="7" />
      <circle className="a" cx="104" cy="58" r="7" />
    </>
  ),
  'vrac-sale': (
    <>
      <path className="s" d="M50 40q-8 24-8 50 0 14 14 14h48q14 0 14-14 0-26-8-50z" />
      <path className="b" d="M50 40h60l-6-12H56z" />
      <rect className="a" x="62" y="62" width="36" height="22" rx="6" />
      <circle className="c" cx="58" cy="94" r="2" />
      <circle className="c" cx="74" cy="96" r="2" />
      <circle className="c" cx="92" cy="95" r="2" />
      <circle className="c" cx="104" cy="94" r="2" />
      <path className="l" d="M124 100V50M124 62l-9-6M124 62l9-6M124 76l-9-6M124 76l9-6" />
      <ellipse className="c" cx="124" cy="44" rx="4" ry="8" />
    </>
  ),
  epicerie: (
    <>
      <rect className="s" x="34" y="44" width="42" height="56" rx="10" />
      <rect className="b" x="38" y="34" width="34" height="12" rx="5" />
      <rect className="a" x="38" y="62" width="34" height="22" rx="4" />
      <rect className="s" x="86" y="58" width="42" height="42" rx="8" />
      <rect className="c" x="86" y="52" width="42" height="12" rx="5" />
      <circle className="a" cx="107" cy="82" r="9" />
    </>
  ),
  boissons: (
    <>
      <rect className="b" x="40" y="48" width="30" height="58" rx="10" />
      <rect className="b" x="48" y="24" width="14" height="28" rx="5" />
      <rect className="s" x="40" y="68" width="30" height="20" />
      <path className="s" d="M90 52h40l-6 52H96z" />
      <path className="a" d="M93 72h34l-3 32H96z" />
      <circle className="c" cx="112" cy="46" r="5" />
      <path className="l" d="M118 36l8-14" />
    </>
  ),
  cremerie: (
    <>
      <path className="s" d="M42 40h30v62q0 4-4 4H46q-4 0-4-4z" />
      <path className="b" d="M46 24h22l4 16H42z" />
      <rect className="a" x="42" y="62" width="30" height="20" />
      <path className="c" d="M86 98V74l44-14v38z" />
      <path className="a" d="M86 74l44-14-6-12-38 8z" />
      <circle className="s" cx="108" cy="84" r="4" />
      <circle className="s" cx="120" cy="76" r="3" />
    </>
  ),
  hygiene: (
    <>
      <rect className="a" x="48" y="48" width="36" height="58" rx="10" />
      <rect className="b" x="58" y="30" width="16" height="20" rx="4" />
      <rect className="b" x="58" y="22" width="30" height="10" rx="4" />
      <rect className="s" x="52" y="68" width="28" height="18" rx="4" />
      <circle className="s" cx="108" cy="46" r="10" />
      <circle className="s" cx="128" cy="68" r="7" />
      <circle className="s" cx="112" cy="84" r="12" />
      <circle className="c" cx="40" cy="36" r="4" />
    </>
  ),
  autre: (
    <>
      <path className="b" d="M34 58h92l-10 44H44z" />
      <path className="l" d="M52 58l22-26M108 58L86 32" />
      <circle className="a" cx="62" cy="52" r="10" />
      <circle className="c" cx="88" cy="48" r="9" />
      <circle className="s" cx="104" cy="54" r="7" />
      <path className="s" d="M56 70h48M54 84h52" />
    </>
  ),
};

/** Original flat illustration of a storefront category. Fills its container, palette from tokens. */
export function CategoryIllustration({
  category,
  label,
  className,
  id,
  'data-testid': testId,
}: CategoryIllustrationProps) {
  return (
    <svg
      className={cx('kl-ill', 'kl-ill--' + category, className)}
      id={id}
      data-testid={testId}
      viewBox="0 0 160 120"
      preserveAspectRatio="xMidYMid slice"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <rect className="bg" width="160" height="120" />
      {DRAWINGS[category]}
    </svg>
  );
}
