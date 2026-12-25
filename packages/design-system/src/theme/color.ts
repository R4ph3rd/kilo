/** Pure colour maths on `#rrggbb` strings (WCAG 2.1). */
export const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const channels = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. Both arguments are `#rrggbb`. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** `amount` (0 to 1) of `other` mixed into `base`. */
export function mix(base: string, other: string, amount: number): string {
  const o = channels(other);
  return (
    '#' +
    channels(base)
      .map((c, i) =>
        Math.round(c + ((o[i] as number) - c) * amount)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
