/** Internal helper (not exported from the package index): QR code as a single SVG path. */
import qrcode from '../../vendor/qrcode.js';

export function QrCode({ value, size = 72 }: { value: string; size?: number }) {
  const q = qrcode(0, 'M');
  q.addData(value);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return (
    <svg
      className="kl-qr"
      width={size}
      height={size}
      viewBox={`-2 -2 ${n + 4} ${n + 4}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={'QR ' + value}
    >
      <path d={d} />
    </svg>
  );
}
