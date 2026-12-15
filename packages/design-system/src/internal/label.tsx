import type { CSSProperties } from 'react';

/** Template options shared by the three printed labels. All optional: defaults reproduce the shipped templates. */
export interface LabelTemplateProps {
  /** Paper width in millimetres. Default depends on the label type. */
  widthMm?: number;
  /** Paper height in millimetres. Default: grows with content. */
  heightMm?: number;
  /** Multiplier applied to every font size of the label. Default 1. */
  fontScale?: number;
  /** Store logo printed above the name. Absent: nothing printed. */
  logoSrc?: string;
  /** Accessible text of the logo. Default empty (decorative). */
  logoAlt?: string;
}

export function labelStyle(
  { widthMm, heightMm, fontScale }: LabelTemplateProps,
  defaultWidthMm: number,
): CSSProperties {
  const w = widthMm ?? defaultWidthMm;
  if (!(w > 0)) throw new RangeError(`widthMm must be positive, got ${w}`);
  if (heightMm !== undefined && !(heightMm > 0)) {
    throw new RangeError(`heightMm must be positive, got ${heightMm}`);
  }
  if (fontScale !== undefined && !(fontScale > 0)) {
    throw new RangeError(`fontScale must be positive, got ${fontScale}`);
  }
  const style: Record<string, string> = { '--kl-label-w': `${w}mm` };
  if (heightMm !== undefined) style['--kl-label-h'] = `${heightMm}mm`;
  if (fontScale !== undefined) style['--kl-label-scale'] = String(fontScale);
  return style as CSSProperties;
}

export function LabelLogo({ src, alt }: { src?: string; alt?: string }) {
  if (!src) return null;
  return <img className="kl-label__logo" src={src} alt={alt ?? ''} />;
}
