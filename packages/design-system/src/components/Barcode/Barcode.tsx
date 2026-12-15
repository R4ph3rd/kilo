/** Internal helper (not exported from the package index): EAN-13 barcode as SVG. */
const EAN_L = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];
const EAN_P = [
  'LLLLLL',
  'LLGLGG',
  'LLGGLG',
  'LLGGGL',
  'LGLLGG',
  'LGGLLG',
  'LGGGLL',
  'LGLGLG',
  'LGLGGL',
  'LGGLGL',
];

/** Build EAN-13 module bits from the first 12 digits; the check digit is computed. */
export function ean13(d12: string): { bits: string; text: string } {
  const d = d12.slice(0, 12).split('').map(Number);
  d.push((10 - (d.reduce((s, n, i) => s + n * (i % 2 ? 3 : 1), 0) % 10)) % 10);
  const R = EAN_L.map((c) => c.replace(/./g, (b) => (b === '1' ? '0' : '1')));
  const G = R.map((c) => c.split('').reverse().join(''));
  let bits = '101';
  for (let i = 1; i <= 6; i++) {
    const table = EAN_P[d[0] as number]?.[i - 1] === 'L' ? EAN_L : G;
    bits += table[d[i] as number];
  }
  bits += '01010';
  for (let i = 7; i <= 12; i++) bits += R[d[i] as number];
  return { bits: bits + '101', text: d.join('') };
}

export function Barcode({ digits }: { digits: string }) {
  const { bits, text } = ean13(digits);
  return (
    <span className="kl-barcode">
      <svg
        viewBox="-11 0 117 40"
        preserveAspectRatio="none"
        role="img"
        aria-label={'Code EAN-13 ' + text}
      >
        {bits
          .split('')
          .map((b, i) => b === '1' && <rect key={i} x={i} y="0" width="1.02" height="40" />)}
      </svg>
      <span>{text}</span>
    </span>
  );
}
