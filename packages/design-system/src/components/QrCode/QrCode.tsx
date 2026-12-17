import qrcode from '../../vendor/qrcode.js';
import { cx, type CommonProps } from '../../internal/cx';

export interface QrCodeProps extends CommonProps {
  /** Text encoded in the code (a bin id, a pairing payload). */
  value: string;
  /** Side in px (square). Default 72. */
  size?: number;
  /** Accessible name already translated. Default `QR <value>`; pass a label when the value is a secret. */
  label?: string;
}

/** QR code as a single SVG path, black on white in both themes (scannable). */
export function QrCode({
  value,
  size = 72,
  label,
  className,
  id,
  'data-testid': testId,
}: QrCodeProps) {
  const q = qrcode(0, 'M');
  q.addData(value);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return (
    <svg
      className={cx('kl-qr', className)}
      id={id}
      data-testid={testId}
      width={size}
      height={size}
      viewBox={`-2 -2 ${n + 4} ${n + 4}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label ?? 'QR ' + value}
    >
      <path d={d} />
    </svg>
  );
}
