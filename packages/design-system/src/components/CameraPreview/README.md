# CameraPreview

Live camera preview for barcode and QR scanning. Presentational: the app gets the `MediaStream` (getUserMedia) and passes it in.

```tsx
import { CameraPreview } from '@kilo/design-system';
<CameraPreview stream={stream} label="Aperçu de la caméra" />
```

Props: `stream?: MediaStream | null`, `label: string` (accessible name, idle text), `state?: 'idle'|'active'|'error'` (default `active` with a stream, else `idle`), `errorText?: string`.

States: idle (placeholder with scan icon and label), active (`<video autoplay playsinline muted>`, `srcObject` set through a ref), error (alert with icon and `errorText`).

Layout: 100 % of the container width, aspect ratio token `--size-camera-ratio` (4 / 3), `radius-md`, never wider than its container (fits a 320 px viewport).
